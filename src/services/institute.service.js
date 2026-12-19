const db = require('../config/db');

/**
 * Find institute by slug (public — no auth needed).
 */
const findBySlug = async (slug) => {
  const { rows } = await db.query(
    'SELECT * FROM institutes WHERE slug = $1 AND is_active = true',
    [slug]
  );
  return rows[0] || null;
};

/**
 * Find institute by id.
 */
const findById = async (id) => {
  const { rows } = await db.query(
    'SELECT * FROM institutes WHERE id = $1',
    [id]
  );
  return rows[0] || null;
};

/**
 * Find institute by email.
 */
const findByEmail = async (email) => {
  const { rows } = await db.query(
    'SELECT * FROM institutes WHERE email = $1',
    [email.toLowerCase()]
  );
  return rows[0] || null;
};

/**
 * Create institute — returns the new row.
 */
const createInstitute = async ({
  name, slug, email, phone, address, city, state, pincode,
  website, affiliation, instituteType,
}) => {
  const { rows } = await db.query(
    `INSERT INTO institutes
       (name, slug, email, phone, address, city, state, pincode,
        website, affiliation, institute_type)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     RETURNING *`,
    [
      name, slug, email.toLowerCase(), phone || null,
      address || null, city || null, state || null, pincode || null,
      website || null, affiliation || null, instituteType || 'college',
    ]
  );
  return rows[0];
};

/**
 * Update institute details.
 */
const updateInstitute = async (id, fields) => {
  const allowed = ['name','phone','address','city','state','pincode','logo_url',
                   'website','affiliation','is_active','subscription_plan'];
  const setClauses = [];
  const values = [];
  let i = 1;

  for (const key of allowed) {
    if (fields[key] !== undefined) {
      setClauses.push(`${key} = $${i++}`);
      values.push(fields[key]);
    }
  }
  if (!setClauses.length) return findById(id);

  setClauses.push('updated_at = CURRENT_TIMESTAMP');
  values.push(id);

  const { rows } = await db.query(
    `UPDATE institutes SET ${setClauses.join(', ')} WHERE id = $${i} RETURNING *`,
    values
  );
  return rows[0] || null;
};

/**
 * List all departments of an institute.
 */
const getDepartments = async (instituteId) => {
  const { rows } = await db.query(
    `SELECT * FROM departments
     WHERE institute_id = $1 AND is_active = true
     ORDER BY name`,
    [instituteId]
  );
  return rows;
};

/**
 * Find department by id (within an institute).
 */
const findDepartmentById = async (deptId, instituteId) => {
  const { rows } = await db.query(
    'SELECT * FROM departments WHERE id = $1 AND institute_id = $2',
    [deptId, instituteId]
  );
  return rows[0] || null;
};

/**
 * Create a department inside an institute.
 */
const createDepartment = async ({ instituteId, name, code, description }) => {
  const { rows } = await db.query(
    `INSERT INTO departments (institute_id, name, code, description)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [instituteId, name, code || null, description || null]
  );
  return rows[0];
};

/**
 * Update a department.
 */
const updateDepartment = async (deptId, { name, code, description, isActive }) => {
  const { rows } = await db.query(
    `UPDATE departments
     SET name = COALESCE($1, name),
         code = COALESCE($2, code),
         description = COALESCE($3, description),
         is_active = COALESCE($4, is_active),
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $5
     RETURNING *`,
    [name, code, description, isActive, deptId]
  );
  return rows[0] || null;
};

/**
 * List all institutes (super_admin only).
 */
const listAll = async ({ search = '', limit = 20, offset = 0 } = {}) => {
  const { rows } = await db.query(
    `SELECT id, name, slug, email, phone, city, state,
            institute_type, subscription_plan, is_active, created_at
     FROM institutes
     WHERE ($1 = '' OR name ILIKE '%' || $1 || '%' OR email ILIKE '%' || $1 || '%')
     ORDER BY created_at DESC
     LIMIT $2 OFFSET $3`,
    [search, limit, offset]
  );
  return rows;
};

/**
 * Count total institutes (for pagination).
 */
const countAll = async (search = '') => {
  const { rows } = await db.query(
    `SELECT COUNT(*)::int AS count FROM institutes
     WHERE ($1 = '' OR name ILIKE '%' || $1 || '%' OR email ILIKE '%' || $1 || '%')`,
    [search]
  );
  return rows[0].count;
};

module.exports = {
  findBySlug, findById, findByEmail,
  createInstitute, updateInstitute,
  getDepartments, findDepartmentById, createDepartment, updateDepartment,
  listAll, countAll,
};

