const express = require('express');
const bcrypt = require('bcrypt');
const pool = require('../db');
const { asString, isValidEmail, passwordTooLong } = require('../utils/validate');
const { loginUser } = require('../utils/session');
const { loginLimiter } = require('../middleware/rateLimit');

const studentLoginLimiter = loginLimiter('auth/login');
const adminLoginLimiter = loginLimiter('auth/admin-login');

const router = express.Router();

// ---------- REGISTER ----------
router.get('/register', (req, res) => {
  res.render('auth/register', { message: null });
});

router.post('/register', async (req, res) => {
  const full_name = asString(req.body.full_name).trim();
  const email = asString(req.body.email).trim().toLowerCase();
  const student_id_number = asString(req.body.student_id_number).trim();
  const password = asString(req.body.password);
  const confirm_password = asString(req.body.confirm_password);

  const fail = (text, status = 400) =>
    res.status(status).render('auth/register', {
      message: { type: 'error', text },
      formData: req.body,
    });

  if (!full_name || !email || !student_id_number || !password || !confirm_password) {
    return fail('All fields are required.');
  }
  // These limits match the column sizes in schema.sql; going over would be a database error
  if (full_name.length > 100 || email.length > 150 || student_id_number.length > 50) {
    return fail('A field is too long. Limits: name 100 characters, email 150, student ID 50.');
  }
  if (!isValidEmail(email)) {
    return fail('Please enter a valid email address.');
  }
  if (password !== confirm_password) {
    return fail('Passwords do not match.');
  }
  if (password.length < 6) {
    return fail('Password must be at least 6 characters.');
  }
  if (passwordTooLong(password)) {
    return fail('Password is too long (72 bytes maximum).');
  }

  try {
    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      return fail('That email is already registered.');
    }

    const password_hash = await bcrypt.hash(password, 10);
    await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role, student_id_number)
       VALUES ($1, $2, $3, 'student', $4)`,
      [full_name, email, password_hash, student_id_number]
    );

    res.redirect('/login?registered=1');
  } catch (err) {
    // 23505 = unique violation: the same email was registered between our check and the insert
    if (err.code === '23505') {
      return fail('That email is already registered.');
    }
    console.error(err);
    fail('Something went wrong. Please try again.', 500);
  }
});

// ---------- STUDENT LOGIN ----------
router.get('/login', (req, res) => {
  res.render('auth/login', { message: null, registered: req.query.registered === '1' });
});

router.post('/login', studentLoginLimiter, async (req, res) => {
  const email = asString(req.body.email).trim().toLowerCase();
  const password = asString(req.body.password);

  if (!email || !password) {
    return res.status(400).render('auth/login', {
      message: { type: 'error', text: 'Email and password are required.' },
      formData: req.body,
    });
  }

  try {
    const result = await pool.query(
      `SELECT id, full_name, email, password_hash, role
       FROM users WHERE email = $1 AND role = 'student'`,
      [email]
    );

    if (result.rows.length === 0) {
      return res.status(401).render('auth/login', {
        message: { type: 'error', text: 'Invalid email or password.' },
        formData: req.body,
      });
    }

    const student = result.rows[0];
    const passwordMatches = await bcrypt.compare(password, student.password_hash);

    if (!passwordMatches) {
      return res.status(401).render('auth/login', {
        message: { type: 'error', text: 'Invalid email or password.' },
        formData: req.body,
      });
    }

    // Save just enough info in the session (under a fresh session ID)
    await loginUser(req, {
      id: student.id,
      full_name: student.full_name,
      role: student.role,
    });

    res.redirect('/student/dashboard');
  } catch (err) {
    console.error(err);
    res.status(500).render('auth/login', {
      message: { type: 'error', text: 'Something went wrong. Please try again.' },
      formData: req.body,
    });
  }
});

// ---------- ADMIN LOGIN ----------
router.get('/admin/login', (req, res) => {
  res.render('auth/admin-login', { message: null });
});

router.post('/admin/login', adminLoginLimiter, async (req, res) => {
  const email = asString(req.body.email).trim().toLowerCase();
  const password = asString(req.body.password);

  if (!email || !password) {
    return res.status(400).render('auth/admin-login', {
      message: { type: 'error', text: 'Email and password are required.' },
      formData: req.body,
    });
  }

  try {
    const result = await pool.query(
      `SELECT id, full_name, email, password_hash, role, department, admin_level
       FROM users WHERE email = $1 AND role = 'admin'`,
      [email]
    );

    if (result.rows.length === 0) {
      return res.status(401).render('auth/admin-login', {
        message: { type: 'error', text: 'Invalid email or password.' },
        formData: req.body,
      });
    }

    const admin = result.rows[0];
    const passwordMatches = await bcrypt.compare(password, admin.password_hash);

    if (!passwordMatches) {
      return res.status(401).render('auth/admin-login', {
        message: { type: 'error', text: 'Invalid email or password.' },
        formData: req.body,
      });
    }

    await loginUser(req, {
      id: admin.id,
      full_name: admin.full_name,
      role: admin.role,
      department: admin.department,
      admin_level: admin.admin_level,
    });

    res.redirect('/admin/dashboard');
  } catch (err) {
    console.error(err);
    res.status(500).render('auth/admin-login', {
      message: { type: 'error', text: 'Something went wrong. Please try again.' },
      formData: req.body,
    });
  }
});

// ---------- LOGOUT ----------
router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('connect.sid');
    res.redirect('/login');
  });
});

module.exports = router;