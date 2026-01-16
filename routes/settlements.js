const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');
const Settlement = require('../models/Settlement');
const User = require('../models/User');

// @route   GET /api/settlements
// @desc    Get all settlements
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const settlements = await Settlement.find({ isSettled: false })
      .populate('fromUser', 'name username')
      .populate('toUser', 'name username')
      .sort({ createdAt: -1 });
    
    res.json(settlements);
  } catch (error) {
    console.error('Get settlements error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/settlements/my-balances
// @desc    Get current user's balances (who owes me, who I owe)
// @access  Private
router.get('/my-balances', auth, async (req, res) => {
  try {
    const settlements = await Settlement.find({ isSettled: false })
      .populate('fromUser', 'name username')
      .populate('toUser', 'name username');

    const userId = req.user._id.toString();

    // iOwe: settlements where current user is the fromUser (they owe money to toUser)
    const iOwe = settlements
      .filter(s => {
        if (!s.fromUser || !s.fromUser._id) return false;
        return s.fromUser._id.toString() === userId;
      })
      .map(s => ({
        to: s.toUser,
        amount: s.amount
      }));

    // oweMe: settlements where current user is the toUser (fromUser owes them money)
    const oweMe = settlements
      .filter(s => {
        if (!s.toUser || !s.toUser._id) return false;
        return s.toUser._id.toString() === userId;
      })
      .map(s => ({
        from: s.fromUser,
        amount: s.amount
      }));

    console.log(`Balances for user ${req.user.username} (${userId}):`, {
      totalSettlements: settlements.length,
      iOwe: iOwe.length,
      oweMe: oweMe.length,
      iOweTotal: iOwe.reduce((sum, item) => sum + item.amount, 0),
      oweMeTotal: oweMe.reduce((sum, item) => sum + item.amount, 0)
    });

    res.json({
      iOwe,
      oweMe
    });
  } catch (error) {
    console.error('Get my balances error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/settlements/recalculate
// @desc    Manually trigger settlement recalculation
// @access  Private
router.post('/recalculate', auth, async (req, res) => {
  try {
    const expensesRoute = require('./expenses');
    if (expensesRoute.recalculateSettlements) {
      await expensesRoute.recalculateSettlements();
      res.json({ message: 'Settlements recalculated successfully' });
    } else {
      res.status(500).json({ message: 'Recalculation function not available' });
    }
  } catch (error) {
    console.error('Recalculate settlements error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/settlements/:id/settle
// @desc    Mark a settlement as settled
// @access  Private
router.post('/:id/settle', auth, async (req, res) => {
  try {
    const settlement = await Settlement.findById(req.params.id);
    
    if (!settlement) {
      return res.status(404).json({ message: 'Settlement not found' });
    }

    // Only allow if user is involved in the settlement
    if (settlement.fromUser.toString() !== req.user._id.toString() && 
        settlement.toUser.toString() !== req.user._id.toString() &&
        req.user.role !== 'superadmin') {
      return res.status(403).json({ message: 'Not authorized' });
    }

    settlement.isSettled = true;
    settlement.settledAt = new Date();
    await settlement.save();

    res.json({ message: 'Settlement marked as settled', settlement });
  } catch (error) {
    console.error('Settle error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
