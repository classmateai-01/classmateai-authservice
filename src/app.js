const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const pgSession = require('connect-pg-simple')(session);

// Passport configuration (must be required AFTER dotenv is loaded in server.js)
const passport = require('./config/passport');
const { pool } = require('./config/db');

// Route modules
const authRoutes          = require('./routes/auth.routes');
const oauthRoutes         = require('./routes/oauth.routes');
const adminRoutes         = require('./routes/admin.routes');
const instituteAuthRoutes = require('./routes/instituteAuth.routes');
const instituteRoutes     = require('./routes/institute.routes');
const errorHandler        = require('./middlewares/error.middleware');

const app = express();

// Cloud Run terminates TLS at a proxy in front of the container — trust its
// X-Forwarded-* headers so req.secure / req.ip and secure cookies behave
// correctly instead of assuming a direct, unproxied connection.
app.set('trust proxy', 1);

// ─── CORS ──────────────────────────────────────────────────────────────────────
// Allow the frontend origin(s) and pass cookies/credentials across origins.
// FRONTEND_URL (and optionally FRONTEND_URLS) may hold one or more
// comma-separated origins, e.g. "https://classmateai.co.in,https://www.classmateai.co.in".
// The production domain is always whitelisted so a missing/misconfigured env
// var in Cloud Run can't silently turn into a CORS failure.
const { getAllowedOrigins } = require('./utils/frontendUrl');
const allowedOrigins = getAllowedOrigins();

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (e.g. curl, mobile apps, server-to-server)
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error(`CORS: Origin '${origin}' is not allowed`));
      }
    },
    credentials: true, // Allow cookies / Authorization headers
  })
);

// ─── Body parsers & cookie parser ─────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// ─── Session (ephemeral — only used during the OAuth handshake) ───────────────
// The session is created when /auth/google is hit, carries state through
// Google's redirect, and is IMMEDIATELY destroyed in the callback controller
// once a JWT has been issued. No session data persists beyond the handshake.
//
// Backed by Postgres (not the default MemoryStore) because Cloud Run can run
// multiple container instances concurrently — the request that starts the
// OAuth handshake and the callback that completes it can land on different
// instances, and MemoryStore doesn't share state between them, which would
// intermittently break Google Sign-In under load.
app.use(
  session({
    store: new pgSession({
      pool,
      tableName: 'session',
      createTableIfMissing: true,
    }),
    secret: process.env.SESSION_SECRET || 'classmate_oauth_session_secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production', // HTTPS only in production
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
      maxAge: 10 * 60 * 1000, // 10 minutes — long enough for the OAuth round-trip
    },
  })
);

// ─── Passport ─────────────────────────────────────────────────────────────────
app.use(passport.initialize());
app.use(passport.session());

// ─── Routes ───────────────────────────────────────────────────────────────────
// Existing ID-Token-based Google auth + register/login/refresh endpoints
app.use('/api/auth', authRoutes);

// New: Passport redirect-based Google OAuth flow
// GET /auth/google        → start OAuth consent
// GET /auth/callback      → receive code, upsert user, issue JWT, redirect
// GET /auth/failure       → redirect to frontend with error
app.use('/auth', oauthRoutes);

// Super admin dashboard API — role-gated inside admin.routes.js
app.use('/api/admin', adminRoutes);

// ── Institute multi-tenant system ─────────────────────────────────────────────
// POST /api/institute/register          — public institute registration
// POST /api/institute/auth/login        — unified login (all roles)
// POST /api/institute/auth/verify-otp   — OTP step
// POST /api/institute/auth/refresh      — token refresh
// GET  /api/institute/auth/me           — current member profile
app.use('/api/institute', instituteAuthRoutes);

// GET  /api/institute                   — list all (super_admin)
// GET  /api/institute/:id               — institute profile
// POST /api/institute/:id/departments   — manage departments
// POST /api/institute/:id/members       — manage members (faculty/student/parent)
// POST /api/institute/:id/parent-links  — link parent ↔ student
app.use('/api/institute', instituteRoutes);

// ─── Health check ─────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok', service: 'auth-service', timestamp: new Date().toISOString() });
});

// ─── Global error handler ─────────────────────────────────────────────────────
app.use(errorHandler);

module.exports = app;
