const jwt = require('jsonwebtoken');

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET || 'access_secret_key';

/**
 * Middleware: verify Institute Member JWT.
 * Populates req.member with { id, email, user_type, role,
 *   institute_id, department_id, designation }
 */
const instituteProtect = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Not authorized — no token provided' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, ACCESS_SECRET);
    // Must have institute_id to be a member token
    if (!decoded.institute_id) {
      return res.status(401).json({ message: 'Not an institute member token' });
    }
    req.member = decoded;
    return next();
  } catch {
    return res.status(401).json({ message: 'Not authorized — token invalid or expired' });
  }
};

/**
 * Middleware: restrict to specific user_types within an institute.
 * Usage: restrictToRole('institute_admin', 'principal')
 */
const restrictToRole = (...roles) => (req, res, next) => {
  if (!req.member || !roles.includes(req.member.user_type)) {
    return res.status(403).json({
      message: `Access denied. Required role(s): ${roles.join(', ')}`,
    });
  }
  next();
};

/**
 * Middleware: ensure the caller belongs to the institute in :instituteId param.
 * Must come after instituteProtect.
 */
const sameInstitute = (req, res, next) => {
  const paramId = req.params.instituteId;
  if (paramId && req.member.institute_id !== paramId) {
    return res.status(403).json({ message: 'Access denied — wrong institute' });
  }
  next();
};

module.exports = { instituteProtect, restrictToRole, sameInstitute };

