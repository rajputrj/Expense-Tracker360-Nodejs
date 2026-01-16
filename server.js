const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/tours', require('./routes/tours'));
app.use('/api/expenses', require('./routes/expenses'));
app.use('/api/settlements', require('./routes/settlements'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'Server is running' });
});

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI || 'mongodb+srv://trackerflow:Lokendra123@cluster0.qxzgmhi.mongodb.net/Tracker360?retryWrites=true&w=majority&appName=Cluster0')
  .then(() => {
    console.log('Connected to MongoDB');
    // Initialize superadmin if not exists
    initializeSuperAdmin();
  })
  .catch((error) => {
    console.error('MongoDB connection error:', error);
  });

// Initialize superadmin
async function initializeSuperAdmin() {
  const User = require('./models/User');
  const bcrypt = require('bcryptjs');
  
  const superAdminExists = await User.findOne({ role: 'superadmin' });
  if (!superAdminExists) {
    const hashedPassword = await bcrypt.hash('superadmin123', 10);
    await User.create({
      username: 'superadmin',
      password: hashedPassword,
      role: 'superadmin',
      name: 'Super Admin'
    });
    console.log('Superadmin created: username=superadmin, password=superadmin123');
  } else {
    // Update existing superadmin with new credentials
    const hashedPassword = await bcrypt.hash('superadmin123', 10);
    await User.findOneAndUpdate(
      { role: 'superadmin' },
      {
        username: 'superadmin',
        password: hashedPassword,
        name: 'Super Admin'
      }
    );
    console.log('Superadmin updated: username=superadmin, password=superadmin123');
  }
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
