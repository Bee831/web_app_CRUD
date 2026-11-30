const express = require('express');
const bcrypt = require('bcryptjs');
const User = require('../models/User');

const router = express.Router();

// POST /api/register
router.post('/register', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).send('Username and password are required.');
    }

    // Explicit duplicate check
    const existing = await User.findOne({
      username: username.toLowerCase().trim()
    });
    if (existing) {
      return res.status(409).send('Username already taken.');
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    await User.create({
      username: username.toLowerCase().trim(),
      password: hashedPassword
    });

    res.redirect('/login.html');
  } catch (err) {
    // Duplicate key error from the unique index (race condition safety net)
    if (err.code === 11000) {
      return res.status(409).send('Username already taken.');
    }
    console.error(err);
    res.status(500).send('Server error.');
  }
});

// POST /api/login
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).send('Username and password are required.');
    }

    const user = await User.findOne({
      username: username.toLowerCase().trim()
    });

    if (!user) {
      return res.status(401).send('Invalid username or password.');
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).send('Invalid username or password.');
    }

    req.session.userId = user._id.toString();
    req.session.username = user.username;

    res.redirect('/dashboard');
  } catch (err) {
    console.error(err);
    res.status(500).send('Server error.');
  }
});

// GET /api/me
router.get('/me', (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ loggedIn: false });
  }
  res.json({ loggedIn: true, username: req.session.username });
});

// POST /api/logout
router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/login.html');
  });
});

module.exports = router;