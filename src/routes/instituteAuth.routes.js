const express = require('express');
const router  = express.Router();

const {
  registerInstitute, login, verifyOtp, refresh, logout, getMe,
} = require('../controllers/instituteAuth.controller');

const { instituteProtect } = require('../middlewares/instituteAuth.middleware');

// ── Public ────────────────────────────────────────────────────────────────────
// Register a new institute + first admin
router.post('/register', registerInstitute);

// Unified login (all roles — faculty / student / parent / admin)
router.post('/auth/login',      login);
router.post('/auth/verify-otp', verifyOtp);
router.post('/auth/refresh',    refresh);

// ── Protected ─────────────────────────────────────────────────────────────────
router.post('/auth/logout', instituteProtect, logout);
router.get('/auth/me',      instituteProtect, getMe);

module.exports = router;

