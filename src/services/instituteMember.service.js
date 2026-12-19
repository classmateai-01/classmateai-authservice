const db = require('../config/db');

/**
 * Sanitize a member — strip password_hash and OTP fields.
 */
const sanitizeMember = (member) => {
  if (!member) return null;
  const m = { ...member };
  delete m.password_hash;
  delete m.otp_code;
  delete m.otp_expires_at;
  return m;
};

/**
 * Find member by email (includes password_hash for auth).
 */
const findByEmail = async (email) => {
  const { rows } = await db.query(
    'SELECT * FROM institute_members WHERE email = $1',
    [email.toLowerCase()]
  );
  return rows[0] || null;
};

/**
 * Find member by id (sanitized).
 */
const findById = async (id) => {
  const { rows } = await db.query(
    'SELECT * FROM institute_members WHERE id = $1',
    [id]
  );
  return rows[0] ? sanitizeMember(rows[0]) : null;
};

/**
 * Find member by id WITH password (for auth service).
 */
const findByIdWithPassword = async (id) => {
  const { rows } = await db.query(
    'SELECT * FROM institute_members WHERE id = $1',
    [id]
  );
  return rows[0] || null;
};

/**
 * Create a new institute member (faculty / student / parent / admin).
 */
const createMember = async ({
  instituteId, departmentId, userType, designation,
  employeeId, rollNumber, fullName, email, phone,
  passwordHash, gender, dateOfBirth, address,
  extraData = {},
}) => {
  const { rows } = await db.query(
    `INSERT INTO institute_members
       (institute_id, department_id, user_type, designation,
        employee_id, roll_number, full_name, email, phone,
        password_hash, gender, date_of_birth, address, extra_data)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
     RETURNING *`,
    [
      instituteId, departmentId || null, userType, designation || null,
      employeeId || null, rollNumber || null, fullName, email.toLowerCase(),
      phone || null, passwordHash || null, gender || null,
      dateOfBirth || null, address || null,
      JSON.stringify(extraData),
    ]
  );
  return sanitizeMember(rows[0]);
};

/**
 * Update member profile / status.
 */
const updateMember = async (id, fields) => {
  const allowed = [
    'full_name','phone','profile_image','designation','department_id',
    'employee_id','roll_number','gender','date_of_birth','address',
    'is_active','extra_data',
  ];
  const setClauses = [];
  const values = [];
  let i = 1;

  for (const col of allowed) {
    const jsKey = col.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
    const val = fields[col] ?? fields[jsKey];
    if (val !== undefined) {
      setClauses.push(`${col} = $${i++}`);
      values.push(col === 'extra_data' ? JSON.stringify(val) : val);
    }
  }
  if (!setClauses.length) return findById(id);

  setClauses.push('updated_at = CURRENT_TIMESTAMP');
  values.push(id);

  const { rows } = await db.query(
    `UPDATE institute_members SET ${setClauses.join(', ')} WHERE id = $${i} RETURNING *`,
    values
  );
  return rows[0] ? sanitizeMember(rows[0]) : null;
};

/**
 * List members of an institute, optionally filtered by type / department.
 */
const listMembers = async ({
  instituteId, userType, departmentId,
  search = '', limit = 50, offset = 0,
}) => {
  const conditions = ['institute_id = $1'];
  const values = [instituteId];
  let i = 2;

  if (userType) { conditions.push(`user_type = $${i++}`); values.push(userType); }
  if (departmentId) { conditions.push(`department_id = $${i++}`); values.push(departmentId); }
  if (search) {
    conditions.push(`(full_name ILIKE $${i} OR email ILIKE $${i} OR roll_number ILIKE $${i} OR employee_id ILIKE $${i})`);
    values.push(`%${search}%`);
    i++;
  }

  const { rows } = await db.query(
    `SELECT id, institute_id, department_id, user_type, designation,
            employee_id, roll_number, full_name, email, phone,
            profile_image, is_active, is_email_verified,
            last_login_at, created_at, extra_data
     FROM institute_members
     WHERE ${conditions.join(' AND ')}
     ORDER BY full_name
     LIMIT $${i} OFFSET $${i + 1}`,
    [...values, limit, offset]
  );
  return rows;
};

/**
 * Count members for pagination.
 */
const countMembers = async ({ instituteId, userType, departmentId, search = '' }) => {
  const conditions = ['institute_id = $1'];
  const values = [instituteId];
  let i = 2;

  if (userType) { conditions.push(`user_type = $${i++}`); values.push(userType); }
  if (departmentId) { conditions.push(`department_id = $${i++}`); values.push(departmentId); }
  if (search) {
    conditions.push(`(full_name ILIKE $${i} OR email ILIKE $${i})`);
    values.push(`%${search}%`);
  }

  const { rows } = await db.query(
    `SELECT COUNT(*)::int AS count FROM institute_members WHERE ${conditions.join(' AND ')}`,
    values
  );
  return rows[0].count;
};

/**
 * Save OTP for a member.
 */
const setOtp = async (memberId, otpCode, expiresAt) => {
  await db.query(
    'UPDATE institute_members SET otp_code=$1, otp_expires_at=$2 WHERE id=$3',
    [otpCode, expiresAt, memberId]
  );
};

/**
 * Clear OTP after verification.
 */
const clearOtp = async (memberId) => {
  await db.query(
    'UPDATE institute_members SET otp_code=NULL, otp_expires_at=NULL WHERE id=$1',
    [memberId]
  );
};

/**
 * Update last login timestamp.
 */
const updateLastLogin = async (memberId) => {
  await db.query(
    'UPDATE institute_members SET last_login_at=CURRENT_TIMESTAMP WHERE id=$1',
    [memberId]
  );
};

/**
 * Link a parent to a student.
 */
const linkParentStudent = async (parentId, studentId, relation = 'guardian') => {
  const { rows } = await db.query(
    `INSERT INTO parent_student_links (parent_id, student_id, relation)
     VALUES ($1, $2, $3)
     ON CONFLICT (parent_id, student_id) DO UPDATE SET relation = EXCLUDED.relation
     RETURNING *`,
    [parentId, studentId, relation]
  );
  return rows[0];
};

/**
 * Get all students linked to a parent.
 */
const getStudentsForParent = async (parentId) => {
  const { rows } = await db.query(
    `SELECT m.id, m.full_name, m.email, m.roll_number, m.profile_image,
            m.department_id, m.extra_data, psl.relation
     FROM parent_student_links psl
     JOIN institute_members m ON m.id = psl.student_id
     WHERE psl.parent_id = $1`,
    [parentId]
  );
  return rows;
};

/**
 * Get all parents linked to a student.
 */
const getParentsForStudent = async (studentId) => {
  const { rows } = await db.query(
    `SELECT m.id, m.full_name, m.email, m.phone, m.profile_image,
            psl.relation
     FROM parent_student_links psl
     JOIN institute_members m ON m.id = psl.parent_id
     WHERE psl.student_id = $1`,
    [studentId]
  );
  return rows;
};

/**
 * Member stats for institute dashboard.
 */
const getMemberStats = async (instituteId) => {
  const { rows } = await db.query(
    `SELECT
       COUNT(*)::int AS total,
       COUNT(*) FILTER (WHERE user_type = 'faculty')::int AS faculty,
       COUNT(*) FILTER (WHERE user_type = 'student')::int AS students,
       COUNT(*) FILTER (WHERE user_type = 'parent')::int AS parents,
       COUNT(*) FILTER (WHERE user_type = 'hod')::int AS hods,
       COUNT(*) FILTER (WHERE user_type = 'principal')::int AS principals,
       COUNT(*) FILTER (WHERE is_active)::int AS active
     FROM institute_members
     WHERE institute_id = $1`,
    [instituteId]
  );
  return rows[0];
};

module.exports = {
  sanitizeMember,
  findByEmail, findById, findByIdWithPassword,
  createMember, updateMember,
  listMembers, countMembers,
  setOtp, clearOtp, updateLastLogin,
  linkParentStudent, getStudentsForParent, getParentsForStudent,
  getMemberStats,
};

