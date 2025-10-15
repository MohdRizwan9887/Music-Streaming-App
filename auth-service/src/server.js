const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const redis = require('redis');
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors());

// Connect to MongoDB
const connectDB = async () => {
  try {
    const mongoURI = process.env.MONGO_URI || 'mongodb://admin:password@mongodb:27017/auth?authSource=admin';
    console.log('Connecting to MongoDB...');
    
    await mongoose.connect(mongoURI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    
    console.log('Auth Service MongoDB Connected Successfully');
  } catch (err) {
    console.error('MongoDB connection error:', err.message);
  }
};

connectDB();

// Connect to Redis
const redisClient = redis.createClient({
  url: process.env.REDIS_URL || 'redis://redis:6379'
});

redisClient.on('error', (err) => console.log('Redis Client Error', err));
redisClient.on('connect', () => console.log('Redis Client Connected'));

redisClient.connect().catch(console.error);

// User Schema
const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  subscription: { 
    type: String, 
    enum: ['free', 'premium', 'artist'],
    default: 'free'
  },
  createdAt: { type: Date, default: Date.now }
});

const User = mongoose.model('User', userSchema);

// Health check endpoint
app.get('/api/auth/health', (req, res) => {
  res.json({ 
    message: 'Auth Service is running',
    mongodb: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    redis: redisClient.isOpen ? 'connected' : 'disconnected'
  });
});

// Debug endpoint to see all users (including passwords for debugging)
app.get('/api/auth/debug-users', async (req, res) => {
  try {
    const users = await User.find({});
    res.json({ 
      users: users.map(u => ({
        id: u._id,
        username: u.username,
        email: u.email,
        password: u.password, // Include for debugging
        subscription: u.subscription
      })), 
      total: users.length 
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Test bcrypt directly
app.get('/api/auth/test-bcrypt', async (req, res) => {
  try {
    const testPassword = 'test123';
    const hashed = await bcrypt.hash(testPassword, 12);
    const match = await bcrypt.compare(testPassword, hashed);
    
    res.json({
      original: testPassword,
      hashed: hashed,
      match: match,
      bcryptWorking: match
    });
  } catch (error) {
    res.status(500).json({ error: error.message, bcryptWorking: false });
  }
});

// Routes
app.post('/api/auth/signup', async (req, res) => {
  try {
    console.log('Signup request received:', { 
      username: req.body.username, 
      email: req.body.email 
    });
    
    const { username, email, password, subscription = 'free' } = req.body;
    
    // Validate input
    if (!username || !email || !password) {
      return res.status(400).json({ message: 'All fields are required' });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    // Check if user exists
    const existingUser = await User.findOne({ $or: [{ email }, { username }] });
    if (existingUser) {
      return res.status(400).json({ message: 'User already exists' });
    }

    // Hash password with error handling
    let hashedPassword;
    try {
      hashedPassword = await bcrypt.hash(password, 12);
      console.log('Password hashed successfully');
    } catch (hashError) {
      console.error('Password hashing failed:', hashError);
      return res.status(500).json({ message: 'Error processing password' });
    }

    // Create user
    const user = new User({
      username,
      email,
      password: hashedPassword,
      subscription
    });

    await user.save();
    console.log('User created successfully:', user.username);

    // Generate JWT
    const token = jwt.sign(
      { userId: user._id, email: user.email },
      process.env.JWT_SECRET || 'fallback_secret',
      { expiresIn: '24h' }
    );

    // Store token in Redis
    await redisClient.set(`token:${user._id}`, token, 'EX', 86400);

    res.status(201).json({
      message: 'User created successfully',
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        subscription: user.subscription
      }
    });
  } catch (error) {
    console.error('Signup error:', error.message);
    res.status(500).json({ message: 'Error creating user', error: error.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    console.log('Login request received:', { 
      email: req.body.email
    });
    
    const { email, password } = req.body;

    // Validate input
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    // Find user
    const user = await User.findOne({ email });
    console.log('User found:', user ? `${user.username} (${user.email})` : 'No user found');
    
    if (!user) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    // Debug: Log stored hash
    console.log('Stored password hash:', user.password.substring(0, 20) + '...');

    // Check password with detailed error handling
    let isMatch;
    try {
      isMatch = await bcrypt.compare(password, user.password);
      console.log('Password comparison result:', isMatch);
    } catch (compareError) {
      console.error('Password comparison failed:', compareError);
      return res.status(500).json({ message: 'Error verifying password' });
    }
    
    if (!isMatch) {
      // Additional debug: Try direct string comparison for testing
      console.log('Direct string comparison:', password === user.password);
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    // Generate JWT
    const token = jwt.sign(
      { userId: user._id, email: user.email },
      process.env.JWT_SECRET || 'fallback_secret',
      { expiresIn: '24h' }
    );

    // Store token in Redis
    await redisClient.set(`token:${user._id}`, token, 'EX', 86400);

    console.log('Login successful for user:', user.username);

    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        subscription: user.subscription
      }
    });
  } catch (error) {
    console.error('Login error:', error.message);
    res.status(500).json({ message: 'Error logging in', error: error.message });
  }
});

// Middleware to verify token
const authMiddleware = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    
    if (!token) {
      return res.status(401).json({ message: 'No token provided' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret');
    req.user = decoded;
    next();
  } catch (error) {
    res.status(401).json({ message: 'Invalid token' });
  }
};

app.get('/api/auth/me', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.userId).select('-password');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching user' });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Auth Service running on port ${PORT}`);
});
