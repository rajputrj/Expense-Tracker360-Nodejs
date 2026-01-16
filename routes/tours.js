const express = require('express');
const router = express.Router();
const { auth, isSuperAdmin } = require('../middleware/auth');
const Tour = require('../models/Tour');
const User = require('../models/User');
const Expense = require('../models/Expense');
const { body, validationResult } = require('express-validator');

// @route   GET /api/tours
// @desc    Get all tours
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const tours = await Tour.find()
      .populate('createdBy', 'name username')
      .populate('users', 'name username')
      .sort({ createdAt: -1 });
    
    res.json(tours);
  } catch (error) {
    console.error('Get tours error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/tours/:id
// @desc    Get tour by ID
// @access  Private
router.get('/:id', auth, async (req, res) => {
  try {
    const tour = await Tour.findById(req.params.id)
      .populate('createdBy', 'name username')
      .populate('users', 'name username');
    
    if (!tour) {
      return res.status(404).json({ message: 'Tour not found' });
    }
    
    res.json(tour);
  } catch (error) {
    console.error('Get tour error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/tours
// @desc    Create a new tour
// @access  Private (Superadmin only)
router.post('/', [
  auth,
  isSuperAdmin,
  body('name').trim().notEmpty().withMessage('Tour name is required'),
  body('description').optional().trim()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, description, startDate, endDate, userIds } = req.body;

    // Validate users if provided
    if (userIds && userIds.length > 0) {
      const users = await User.find({ _id: { $in: userIds }, isActive: true });
      if (users.length !== userIds.length) {
        return res.status(400).json({ message: 'Invalid user IDs' });
      }
    }

    const tour = await Tour.create({
      name,
      description,
      createdBy: req.user._id,
      users: userIds || [],
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
    });

    const populatedTour = await Tour.findById(tour._id)
      .populate('createdBy', 'name username')
      .populate('users', 'name username');

    res.status(201).json(populatedTour);
  } catch (error) {
    console.error('Create tour error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/tours/:id
// @desc    Update tour
// @access  Private (Superadmin only)
router.put('/:id', [
  auth,
  isSuperAdmin,
  body('name').optional().trim().notEmpty().withMessage('Tour name cannot be empty')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, description, startDate, endDate, isActive } = req.body;
    const updateData = {};
    
    if (name) updateData.name = name;
    if (description !== undefined) updateData.description = description;
    if (startDate) updateData.startDate = new Date(startDate);
    if (endDate) updateData.endDate = new Date(endDate);
    if (typeof isActive === 'boolean') updateData.isActive = isActive;

    const tour = await Tour.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    )
      .populate('createdBy', 'name username')
      .populate('users', 'name username');

    if (!tour) {
      return res.status(404).json({ message: 'Tour not found' });
    }

    res.json(tour);
  } catch (error) {
    console.error('Update tour error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/tours/:id/assign-users
// @desc    Assign users to tour
// @access  Private (Superadmin only)
router.post('/:id/assign-users', [
  auth,
  isSuperAdmin,
  body('userIds').isArray().withMessage('userIds must be an array')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { userIds } = req.body;

    // Validate users
    const users = await User.find({ _id: { $in: userIds }, isActive: true });
    if (users.length !== userIds.length) {
      return res.status(400).json({ message: 'Invalid user IDs' });
    }

    const tour = await Tour.findByIdAndUpdate(
      req.params.id,
      { users: userIds },
      { new: true, runValidators: true }
    )
      .populate('createdBy', 'name username')
      .populate('users', 'name username');

    if (!tour) {
      return res.status(404).json({ message: 'Tour not found' });
    }

    res.json(tour);
  } catch (error) {
    console.error('Assign users error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/tours/:id/expenses
// @desc    Get expenses for a tour
// @access  Private
router.get('/:id/expenses', auth, async (req, res) => {
  try {
    const expenses = await Expense.find({ tour: req.params.id })
      .populate('paidBy', 'name username')
      .populate('participants.user', 'name username')
      .sort({ date: -1 });
    
    res.json(expenses);
  } catch (error) {
    console.error('Get tour expenses error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/tours/:id
// @desc    Delete tour
// @access  Private (Superadmin only)
router.delete('/:id', auth, isSuperAdmin, async (req, res) => {
  try {
    const tour = await Tour.findByIdAndDelete(req.params.id);
    
    if (!tour) {
      return res.status(404).json({ message: 'Tour not found' });
    }

    res.json({ message: 'Tour deleted successfully' });
  } catch (error) {
    console.error('Delete tour error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
