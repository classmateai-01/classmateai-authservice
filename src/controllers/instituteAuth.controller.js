const instituteAuthService = require('../services/instituteAuth.service');
const memberService = require('../services/instituteMember.service');

// ─── Cookie helpers ─────────────────────────────────────────────────────────

const setRefreshCookie = (res, token) => {
  const isProd = process.env.NODE_ENV === 'production';
  res.cookie('instituteRefreshToken', token, {
    httpOnly: true,
    secure:   isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge:   7 * 24 * 60 * 60 * 1000, // 7 days
  });
};

const clearRefreshCookie = (res) => {
  const isProd = process.env.NODE_ENV === 'production';
  res.clearCookie('instituteRefreshToken', {
    httpOnly: true,
    secure:   isProd,
    sameSite: isProd ? 'none' : 'lax',
  });
};

// ─── POST /api/institute/register ───────────────────────────────────────────

const registerInstitute = async (req, res, next) => {
  try {
    const {
      instituteName, instituteEmail, phone, address, city, state, pincode,
      website, affiliation, instituteType,
      adminName, adminEmail, adminPassword,
    } = req.body;

    if (!instituteName || !instituteEmail || !adminName || !adminEmail || !adminPassword) {
      return res.status(400).json({
        message: 'instituteName, instituteEmail, adminName, adminEmail, adminPassword are required',
      });
    }

    const { institute, member, accessToken, refreshToken } =
      await instituteAuthService.registerInstitute({
        instituteName, instituteEmail, phone, address, city, state, pincode,
        website, affiliation, instituteType,
        adminName, adminEmail, adminPassword,
      });

    setRefreshCookie(res, refreshToken);

    return res.status(201).json({
      success: true,
      message: 'Institute registered successfully',
      institute,
      member,
      accessToken,
    });
  } catch (err) {
    next(err);
  }
};

// ─── POST /api/institute/auth/login ─────────────────────────────────────────

const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'email and password are required' });
    }

    const result = await instituteAuthService.login({ email, password });

    if (result.otpRequired) {
      return res.status(200).json({
        success:     true,
        otpRequired: true,
        email:       result.email,
        message:     result.message,
      });
    }

    setRefreshCookie(res, result.refreshToken);

    return res.status(200).json({
      success:     true,
      otpRequired: false,
      message:     'Login successful',
      member:      result.member,
      accessToken: result.accessToken,
    });
  } catch (err) {
    next(err);
  }
};

// ─── POST /api/institute/auth/verify-otp ────────────────────────────────────

const verifyOtp = async (req, res, next) => {
  try {
    const { email, otpCode } = req.body;
    if (!email || !otpCode) {
      return res.status(400).json({ message: 'email and otpCode are required' });
    }

    const { member, accessToken, refreshToken } =
      await instituteAuthService.verifyOtp({ email, otpCode });

    setRefreshCookie(res, refreshToken);

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      member,
      accessToken,
    });
  } catch (err) {
    next(err);
  }
};

// ─── POST /api/institute/auth/refresh ───────────────────────────────────────

const refresh = async (req, res, next) => {
  try {
    const token = req.cookies.instituteRefreshToken || req.body.refreshToken;
    if (!token) {
      return res.status(401).json({ message: 'Refresh token required' });
    }

    const { member, accessToken, refreshToken } =
      await instituteAuthService.refreshTokens(token);

    setRefreshCookie(res, refreshToken);

    return res.status(200).json({ success: true, accessToken, member });
  } catch (err) {
    next(err);
  }
};

// ─── POST /api/institute/auth/logout ────────────────────────────────────────

const logout = (req, res) => {
  clearRefreshCookie(res);
  res.status(200).json({ success: true, message: 'Logged out successfully' });
};

// ─── GET /api/institute/auth/me ─────────────────────────────────────────────

const getMe = async (req, res, next) => {
  try {
    const member = await memberService.findById(req.member.id);
    if (!member) return res.status(404).json({ message: 'Member not found' });

    return res.status(200).json({ success: true, member });
  } catch (err) {
    next(err);
  }
};

module.exports = { registerInstitute, login, verifyOtp, refresh, logout, getMe };

