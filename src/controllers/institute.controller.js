const instituteService  = require('../services/institute.service');
const memberService     = require('../services/instituteMember.service');
const instituteAuthSvc  = require('../services/instituteAuth.service');
const { sendMemberInviteEmail } = require('../services/email.service');
const bcrypt            = require('bcryptjs');

// ─── Institute CRUD ──────────────────────────────────────────────────────────

/**
 * GET /api/institute/:instituteId
 * Any authenticated member of this institute can view its profile.
 */
const getInstitute = async (req, res, next) => {
  try {
    const inst = await instituteService.findById(req.params.instituteId);
    if (!inst) return res.status(404).json({ message: 'Institute not found' });
    return res.status(200).json({ success: true, institute: inst });
  } catch (err) { next(err); }
};

/**
 * PATCH /api/institute/:instituteId
 * institute_admin only.
 */
const updateInstitute = async (req, res, next) => {
  try {
    const updated = await instituteService.updateInstitute(req.params.instituteId, req.body);
    return res.status(200).json({ success: true, institute: updated });
  } catch (err) { next(err); }
};

// ─── Departments ─────────────────────────────────────────────────────────────

/**
 * GET /api/institute/:instituteId/departments
 */
const listDepartments = async (req, res, next) => {
  try {
    const depts = await instituteService.getDepartments(req.params.instituteId);
    return res.status(200).json({ success: true, departments: depts });
  } catch (err) { next(err); }
};

/**
 * POST /api/institute/:instituteId/departments
 * institute_admin | principal
 */
const createDepartment = async (req, res, next) => {
  try {
    const { name, code, description } = req.body;
    if (!name) return res.status(400).json({ message: 'Department name is required' });

    const dept = await instituteService.createDepartment({
      instituteId: req.params.instituteId, name, code, description,
    });
    return res.status(201).json({ success: true, department: dept });
  } catch (err) { next(err); }
};

/**
 * PATCH /api/institute/:instituteId/departments/:deptId
 */
const updateDepartment = async (req, res, next) => {
  try {
    const updated = await instituteService.updateDepartment(req.params.deptId, req.body);
    return res.status(200).json({ success: true, department: updated });
  } catch (err) { next(err); }
};

// ─── Members ─────────────────────────────────────────────────────────────────

/**
 * GET /api/institute/:instituteId/members
 * Query: ?type=faculty&departmentId=...&search=...&page=1&limit=50
 */
const listMembers = async (req, res, next) => {
  try {
    const { type, departmentId, search, page = 1, limit = 50 } = req.query;
    const caller = req.member;

    // HOD can only see their own department
    let effectiveDeptId = departmentId;
    if (caller.user_type === 'hod' && !departmentId) {
      effectiveDeptId = caller.department_id;
    }

    const offset = (Number(page) - 1) * Number(limit);

    const [members, total] = await Promise.all([
      memberService.listMembers({
        instituteId:  req.params.instituteId,
        userType:     type || undefined,
        departmentId: effectiveDeptId || undefined,
        search:       search || '',
        limit:        Number(limit),
        offset,
      }),
      memberService.countMembers({
        instituteId:  req.params.instituteId,
        userType:     type || undefined,
        departmentId: effectiveDeptId || undefined,
        search:       search || '',
      }),
    ]);

    return res.status(200).json({
      success: true,
      members,
      pagination: { total, page: Number(page), limit: Number(limit), pages: Math.ceil(total / limit) },
    });
  } catch (err) { next(err); }
};

/**
 * GET /api/institute/:instituteId/members/:memberId
 */
const getMember = async (req, res, next) => {
  try {
    const member = await memberService.findById(req.params.memberId);
    if (!member || member.institute_id !== req.params.instituteId) {
      return res.status(404).json({ message: 'Member not found' });
    }
    return res.status(200).json({ success: true, member });
  } catch (err) { next(err); }
};

/**
 * POST /api/institute/:instituteId/members
 * Add faculty / student / parent (admin & principal only).
 * Body: { userType, fullName, email, phone, departmentId?,
 *          designation?, employeeId?, rollNumber?, password?,
 *          gender?, dateOfBirth?, address?, extraData? }
 */
const addMember = async (req, res, next) => {
  try {
    const {
      userType, fullName, email, phone,
      departmentId, designation, employeeId, rollNumber,
      password, gender, dateOfBirth, address, extraData,
    } = req.body;

    if (!userType || !fullName || !email) {
      return res.status(400).json({ message: 'userType, fullName, email are required' });
    }

    const validTypes = ['principal','hod','faculty','student','parent'];
    if (!validTypes.includes(userType)) {
      return res.status(400).json({ message: `userType must be one of: ${validTypes.join(', ')}` });
    }

    // Check email uniqueness
    const existing = await memberService.findByEmail(email);
    if (existing) {
      return res.status(409).json({ message: 'Email is already registered' });
    }

    // HOD must be assigned to a department
    if (userType === 'hod' && !departmentId) {
      return res.status(400).json({ message: 'departmentId is required when creating an HOD' });
    }

    // Hash password if provided, else generate a temp one
    let passwordHash = null;
    const plainPassword = password || Math.random().toString(36).slice(-8) + 'A1!';
    const salt = await bcrypt.genSalt(10);
    passwordHash = await bcrypt.hash(plainPassword, salt);

    const member = await memberService.createMember({
      instituteId:  req.params.instituteId,
      departmentId: departmentId || null,
      userType,
      designation: designation || (userType === 'hod' ? 'Head of Department' : undefined),
      employeeId,
      rollNumber,
      fullName,
      email,
      phone,
      passwordHash,
      gender,
      dateOfBirth,
      address,
      extraData: extraData || {},
    });

    // Email credentials to the new member (HOD / faculty / etc.)
    let emailSent = false;
    let emailError = null;
    try {
      const [inst, depts] = await Promise.all([
        instituteService.findById(req.params.instituteId),
        departmentId
          ? instituteService.getDepartments(req.params.instituteId)
          : Promise.resolve([]),
      ]);
      const dept = (depts || []).find((d) => d.id === departmentId);
      await sendMemberInviteEmail({
        email,
        name: fullName,
        role: userType,
        instituteName: inst?.name,
        departmentName: dept?.name,
        tempPassword: plainPassword,
      });
      emailSent = true;
    } catch (mailErr) {
      emailError = mailErr.message || 'Failed to send invite email';
      console.error('[addMember] invite email failed:', emailError);
    }

    return res.status(201).json({
      success: true,
      message: emailSent
        ? `${userType} added successfully — invite email sent`
        : `${userType} added successfully${emailError ? ` (email failed: ${emailError})` : ''}`,
      member,
      emailSent,
      // Return temp password only if admin didn't supply one (useful if email failed)
      ...(password ? {} : { tempPassword: plainPassword }),
    });
  } catch (err) { next(err); }
};

/**
 * PATCH /api/institute/:instituteId/members/:memberId
 */
const updateMember = async (req, res, next) => {
  try {
    const updated = await memberService.updateMember(req.params.memberId, req.body);
    return res.status(200).json({ success: true, member: updated });
  } catch (err) { next(err); }
};

/**
 * POST /api/institute/:instituteId/members/:memberId/reset-password
 * institute_admin can reset any member's password.
 */
const resetMemberPassword = async (req, res, next) => {
  try {
    const { newPassword } = req.body;
    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ message: 'newPassword must be at least 6 characters' });
    }
    await instituteAuthSvc.setMemberPassword(req.params.memberId, newPassword);
    return res.status(200).json({ success: true, message: 'Password reset successfully' });
  } catch (err) { next(err); }
};

// ─── Parent ↔ Student links ───────────────────────────────────────────────────

/**
 * POST /api/institute/:instituteId/parent-links
 * { parentId, studentId, relation? }
 */
const linkParentStudent = async (req, res, next) => {
  try {
    const { parentId, studentId, relation } = req.body;
    if (!parentId || !studentId) {
      return res.status(400).json({ message: 'parentId and studentId are required' });
    }
    const link = await memberService.linkParentStudent(parentId, studentId, relation);
    return res.status(201).json({ success: true, link });
  } catch (err) { next(err); }
};

/**
 * GET /api/institute/:instituteId/parent-links/parent/:parentId
 */
const getStudentsForParent = async (req, res, next) => {
  try {
    const students = await memberService.getStudentsForParent(req.params.parentId);
    return res.status(200).json({ success: true, students });
  } catch (err) { next(err); }
};

/**
 * GET /api/institute/:instituteId/parent-links/student/:studentId
 */
const getParentsForStudent = async (req, res, next) => {
  try {
    const parents = await memberService.getParentsForStudent(req.params.studentId);
    return res.status(200).json({ success: true, parents });
  } catch (err) { next(err); }
};

// ─── Dashboard stats ─────────────────────────────────────────────────────────

/**
 * GET /api/institute/:instituteId/stats
 */
const getStats = async (req, res, next) => {
  try {
    const stats = await memberService.getMemberStats(req.params.instituteId);
    return res.status(200).json({ success: true, stats });
  } catch (err) { next(err); }
};

// ─── Super-admin: list all institutes ────────────────────────────────────────

/**
 * GET /api/institute (super_admin only via existing protect+restrictTo middleware)
 */
const listAllInstitutes = async (req, res, next) => {
  try {
    const { search = '', page = 1, limit = 20 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);
    const [institutes, total] = await Promise.all([
      instituteService.listAll({ search, limit: Number(limit), offset }),
      instituteService.countAll(search),
    ]);
    return res.status(200).json({
      success: true, institutes,
      pagination: { total, page: Number(page), limit: Number(limit), pages: Math.ceil(total / Number(limit)) },
    });
  } catch (err) { next(err); }
};

module.exports = {
  getInstitute, updateInstitute,
  listDepartments, createDepartment, updateDepartment,
  listMembers, getMember, addMember, updateMember, resetMemberPassword,
  linkParentStudent, getStudentsForParent, getParentsForStudent,
  getStats, listAllInstitutes,
};

