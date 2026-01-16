const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');
const Expense = require('../models/Expense');
const Settlement = require('../models/Settlement');
const User = require('../models/User');
const { body, validationResult } = require('express-validator');

// @route   GET /api/expenses
// @desc    Get all expenses
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const { tour } = req.query;
    const query = tour ? { tour } : {};
    
    const expenses = await Expense.find(query)
      .populate('paidBy', 'name username')
      .populate('participants.user', 'name username')
      .populate('tour', 'name')
      .sort({ date: -1 });
    
    res.json(expenses);
  } catch (error) {
    console.error('Get expenses error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/expenses
// @desc    Create a new expense
// @access  Private
router.post('/', [
  auth,
  body('description').trim().notEmpty().withMessage('Description is required'),
  body('amount').isFloat({ min: 0.01 }).withMessage('Amount must be greater than 0'),
  body('participants').isArray({ min: 1 }).withMessage('At least one participant is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      console.log('Validation errors:', errors.array());
      return res.status(400).json({ errors: errors.array() });
    }

    const { description, amount, participants, tour } = req.body;

    console.log('Creating expense:', { description, amount, participantsCount: participants?.length, tour });

    // Validate participants
    if (!participants || !Array.isArray(participants) || participants.length === 0) {
      return res.status(400).json({ message: 'At least one participant is required' });
    }

    const participantIds = participants.map(p => p.user).filter(id => id);
    if (participantIds.length === 0) {
      return res.status(400).json({ message: 'Invalid participants - no valid user IDs' });
    }

    const users = await User.find({ _id: { $in: participantIds }, isActive: true });
    
    if (users.length !== participantIds.length) {
      console.log('User validation failed:', { requested: participantIds.length, found: users.length });
      return res.status(400).json({ message: 'Invalid participants - some users not found or inactive' });
    }

    // Calculate total share
    const totalShare = participants.reduce((sum, p) => sum + (parseFloat(p.share) || 0), 0);
    if (Math.abs(totalShare - parseFloat(amount)) > 0.01) {
      console.log('Share validation failed:', { totalShare, amount });
      return res.status(400).json({ message: `Total share (${totalShare}) must equal amount (${amount})` });
    }

    // Create expense
    const expense = await Expense.create({
      description,
      amount: parseFloat(amount),
      paidBy: req.user._id,
      tour: tour || null,
      participants: participants.map(p => ({
        user: p.user,
        share: parseFloat(p.share) || 0
      }))
    });

    console.log('Expense created successfully:', expense._id);

    // Recalculate settlements
    await recalculateSettlements();

    const populatedExpense = await Expense.findById(expense._id)
      .populate('paidBy', 'name username')
      .populate('participants.user', 'name username')
      .populate('tour', 'name');

    res.status(201).json(populatedExpense);
  } catch (error) {
    console.error('Create expense error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// @route   DELETE /api/expenses/:id
// @desc    Delete an expense
// @access  Private
router.delete('/:id', auth, async (req, res) => {
  try {
    const expense = await Expense.findById(req.params.id);
    
    if (!expense) {
      return res.status(404).json({ message: 'Expense not found' });
    }

    // Only allow deletion if user is superadmin or the one who paid
    if (req.user.role !== 'superadmin' && expense.paidBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to delete this expense' });
    }

    await Expense.findByIdAndDelete(req.params.id);
    
    // Recalculate settlements
    await recalculateSettlements();

    res.json({ message: 'Expense deleted successfully' });
  } catch (error) {
    console.error('Delete expense error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Function to recalculate all settlements
async function recalculateSettlements() {
  try {
    // Clear existing settlements
    await Settlement.deleteMany({ isSettled: false });

    // Get all active users (only regular users for settlements, not superadmin)
    const users = await User.find({ isActive: true, role: 'user' });
    const userIds = users.map(u => u._id);

    // Get all expenses (for settlement calculation, include all tours)
    const expenses = await Expense.find().populate('paidBy', '_id').populate('participants.user', '_id');

    // Calculate net balances for each user
    const balances = {};
    userIds.forEach(userId => {
      balances[userId.toString()] = 0;
    });

    expenses.forEach(expense => {
      const paidBy = expense.paidBy._id ? expense.paidBy._id.toString() : expense.paidBy.toString();
      
      // Only process if the person who paid is a regular user (not superadmin)
      if (userIds.some(id => id.toString() === paidBy)) {
        // Add the full amount to the person who paid
        balances[paidBy] = (balances[paidBy] || 0) + expense.amount;
      }

      // Subtract each participant's share (including the person who paid if they're a participant)
      expense.participants.forEach(participant => {
        const userId = participant.user._id ? participant.user._id.toString() : participant.user.toString();
        // Only process if participant is a regular user
        if (userIds.some(id => id.toString() === userId)) {
          balances[userId] = (balances[userId] || 0) - participant.share;
        }
      });
    });

    console.log('Calculated balances:', balances);

    // Create settlement records
    const settlements = [];
    const processed = new Set();

    for (let i = 0; i < userIds.length; i++) {
      for (let j = i + 1; j < userIds.length; j++) {
        const user1 = userIds[i].toString();
        const user2 = userIds[j].toString();
        const key = [user1, user2].sort().join('-');

        if (processed.has(key)) continue;
        processed.add(key);

        const balance1 = balances[user1] || 0;
        const balance2 = balances[user2] || 0;
        const netBalance = balance1 - balance2;

        if (Math.abs(netBalance) > 0.01) {
          if (netBalance > 0) {
            settlements.push({
              fromUser: user2,
              toUser: user1,
              amount: netBalance
            });
          } else {
            settlements.push({
              fromUser: user1,
              toUser: user2,
              amount: Math.abs(netBalance)
            });
          }
        }
      }
    }

    // Simplify settlements (optimize who owes whom)
    const simplifiedSettlements = simplifySettlements(settlements, balances);

    // Save settlements
    for (const settlement of simplifiedSettlements) {
      await Settlement.findOneAndUpdate(
        {
          fromUser: settlement.fromUser,
          toUser: settlement.toUser,
          isSettled: false
        },
        {
          fromUser: settlement.fromUser,
          toUser: settlement.toUser,
          amount: settlement.amount,
          isSettled: false
        },
        { upsert: true, new: true }
      );
    }
  } catch (error) {
    console.error('Recalculate settlements error:', error);
  }
}

// Simplify settlements using minimum cash flow algorithm
function simplifySettlements(settlements, balances) {
  const netBalances = { ...balances };
  const simplified = [];

  // Get all users with non-zero balances
  const users = Object.keys(netBalances).filter(u => Math.abs(netBalances[u]) > 0.01);
  
  while (users.length > 1) {
    // Find max creditor and max debtor
    let maxCreditor = users[0];
    let maxDebtor = users[0];
    
    users.forEach(user => {
      if (netBalances[user] > netBalances[maxCreditor]) {
        maxCreditor = user;
      }
      if (netBalances[user] < netBalances[maxDebtor]) {
        maxDebtor = user;
      }
    });

    const amount = Math.min(
      Math.abs(netBalances[maxCreditor]),
      Math.abs(netBalances[maxDebtor])
    );

    if (amount > 0.01) {
      simplified.push({
        fromUser: maxDebtor,
        toUser: maxCreditor,
        amount: amount
      });

      netBalances[maxCreditor] -= amount;
      netBalances[maxDebtor] += amount;

      // Remove users with zero balance
      if (Math.abs(netBalances[maxCreditor]) < 0.01) {
        users.splice(users.indexOf(maxCreditor), 1);
      }
      if (Math.abs(netBalances[maxDebtor]) < 0.01) {
        users.splice(users.indexOf(maxDebtor), 1);
      }
    } else {
      break;
    }
  }

  return simplified;
}

module.exports = router;
module.exports.recalculateSettlements = recalculateSettlements;
