const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const instituteService = require('./institute.service');
const memberService = require('./instituteMember.service');
const { sendOtpEmail, sendWelcomeEmail } = require('./email.service');

const ACCESS_SECRET  = process.env.JWT_ACCESS_SECRET  || process.env.JWT_SECRET || 'access_secret_key';
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'refresh_secret_key';
const ACCESS_EXPIRY  = process.env.JWT_ACCESS_EXPIRES_IN  || '15m';
const REFRESH_EXPIRY = process.env.JWT_REFRESH_EXPIRES_IN || '7d';

// ─── Token helpers ─────────────────────────────────────────────────────────

const generateAccessToken = (member) =>
  jwt.sign(
    {
      id:               member.id,
      email:            member.email,
      role:             member.user_type,          // keep "role" key for middleware compat
      user_type:        member.user_type,
      institute_id:     member.institute_id,
      department_id:    member.department_id || null,
      designation:      member.designation   || null,
      context:          'institute',               // distinguishes from student/super-admin JWTs
    },
    ACCESS_SECRET,
    { expiresIn: ACCESS_EXPIRY }
  );

const generateRefreshToken = (member) =>
  jwt.sign({ id: member.id, context: 'institute' }, REFRESH_SECRET, { expiresIn: REFRESH_EXPIRY });

// ─── Slug helper ────────────────────────────────────────────────────────────

const slugify = (name) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const uniqueSlug = async (baseName) => {
  let slug = slugify(baseName);
  const { rows } = await require('../config/db').query(
    'SELECT slug FROM institutes WHERE slug LIKE $1 ORDER BY slug',
    [`${slug}%`]
  );
  if (!rows.length) return slug;
  const existing = rows.map(r => r.slug);
  if (!existing.includes(slug)) return slug;
  let n = 2;
  while (existing.includes(`${slug}-${n}`)) n++;
  return `${slug}-${n}`;
};

// ─── Institute Registration ─────────────────────────────────────────────────

/**
 * Register a new institute + create the first institute_admin account.
 * Returns { institute, member, accessToken, refreshToken }
 */
const registerInstitute = async ({
  // Institute fields
  instituteName, instituteEmail, phone, address, city, state, pincode,
  website, affiliation, instituteType,
  // Admin account fields
  adminName, adminEmail, adminPassword,
}) => {
  // 1. Check institute email uniqueness
  const existing = await instituteService.findByEmail(instituteEmail);
  if (existing) {
    const err = new Error('An institute with this email is already registered');
    err.statusCode = 409;
    throw err;
  }

  // 2. Check admin email uniqueness
  const existingMember = await memberService.findByEmail(adminEmail);
  if (existingMember) {
    const err = new Error('This admin email is already in use');
    err.statusCode = 409;
    throw err;
  }

  // 3. Create institute
  const slug = await uniqueSlug(instituteName);
  const institute = await instituteService.createInstitute({
    name: instituteName, slug,
    email: instituteEmail, phone, address, city, state, pincode,
    website, affiliation, instituteType,
  });

  // 4. Hash admin password
  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(adminPassword, salt);

  // 5. Create institute_admin member
  const member = await memberService.createMember({
    instituteId:  institute.id,
    departmentId: null,
    userType:     'institute_admin',
    designation:  'Institute Administrator',
    fullName:     adminName,
    email:        adminEmail,
    passwordHash,
  });

  // 6. Send welcome email (non-blocking)
  sendWelcomeEmail(adminEmail, adminName).catch(e =>
    console.error('Welcome email failed:', e.message)
  );

  // 7. Issue tokens
  const accessToken  = generateAccessToken({ ...member, institute_id: institute.id });
  const refreshToken = generateRefreshToken(member);

  return { institute, member, accessToken, refreshToken };
};

// ─── Unified Login ──────────────────────────────────────────────────────────

/**
 * Step-1 login: verify credentials → send OTP.
 */
const login = async ({ email, password }) => {
  const member = await memberService.findByEmail(email);
  if (!member) {
    const err = new Error('Invalid email or password');
    err.statusCode = 401;
    throw err;
  }

  if (!member.is_active) {
    const err = new Error('Your account has been deactivated. Contact your institute admin.');
    err.statusCode = 403;
    throw err;
  }

  if (!member.password_hash) {
    const err = new Error('No password set for this account. Contact your institute admin.');
    err.statusCode = 400;
    throw err;
  }

  const isMatch = await bcrypt.compare(password, member.password_hash);
  if (!isMatch) {
    const err = new Error('Invalid email or password');
    err.statusCode = 401;
    throw err;
  }

  await memberService.updateLastLogin(member.id);

  const clean        = memberService.sanitizeMember(member);
  const accessToken  = generateAccessToken(clean);
  const refreshToken = generateRefreshToken(clean);

  return {
    otpRequired: false,
    member: clean,
    accessToken,
    refreshToken,
  };
};

// ─── OTP Verify ─────────────────────────────────────────────────────────────

/**
 * Step-2: verify OTP → issue tokens.
 */
const verifyOtp = async ({ email, otpCode }) => {
  const member = await memberService.findByEmail(email);
  if (!member) {
    const err = new Error('Member not found');
    err.statusCode = 404;
    throw err;
  }

  if (!member.otp_code || !member.otp_expires_at) {
    const err = new Error('No verification code requested');
    err.statusCode = 400;
    throw err;
  }

  if (new Date() > new Date(member.otp_expires_at)) {
    const err = new Error('Verification code has expired');
    err.statusCode = 400;
    throw err;
  }

  if (member.otp_code !== otpCode) {
    const err = new Error('Invalid verification code');
    err.statusCode = 400;
    throw err;
  }

  await memberService.clearOtp(member.id);
  await memberService.updateLastLogin(member.id);

  const clean        = memberService.sanitizeMember(member);
  const accessToken  = generateAccessToken(clean);
  const refreshToken = generateRefreshToken(clean);

  return { member: clean, accessToken, refreshToken };
};

// ─── Refresh tokens ──────────────────────────────────────────────────────────

const refreshTokens = async (token) => {
  let decoded;
  try {
    decoded = jwt.verify(token, REFRESH_SECRET);
  } catch {
    const err = new Error('Invalid or expired refresh token');
    err.statusCode = 401;
    throw err;
  }

  if (decoded.context !== 'institute') {
    const err = new Error('Wrong token context');
    err.statusCode = 401;
    throw err;
  }

  const member = await memberService.findById(decoded.id);
  if (!member) {
    const err = new Error('Member not found');
    err.statusCode = 401;
    throw err;
  }

  const accessToken  = generateAccessToken(member);
  const refreshToken = generateRefreshToken(member);
  return { member, accessToken, refreshToken };
};

// ─── Admin: set/reset member password ───────────────────────────────────────

const setMemberPassword = async (memberId, newPassword) => {
  const salt = await bcrypt.genSalt(10);
  const hash = await bcrypt.hash(newPassword, salt);
  await require('../config/db').query(
    'UPDATE institute_members SET password_hash=$1, updated_at=CURRENT_TIMESTAMP WHERE id=$2',
    [hash, memberId]
  );
};

module.exports = {
  registerInstitute,
  login,
  verifyOtp,
  refreshTokens,
  setMemberPassword,
  generateAccessToken,
  generateRefreshToken,
};

