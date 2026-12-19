const express = require('express');
const router  = express.Router();

const {
  getInstitute, updateInstitute,
  listDepartments, createDepartment, updateDepartment,
  listMembers, getMember, addMember, updateMember, resetMemberPassword,
  linkParentStudent, getStudentsForParent, getParentsForStudent,
  getStats, listAllInstitutes,
} = require('../controllers/institute.controller');

const { instituteProtect, restrictToRole, sameInstitute } =
  require('../middlewares/instituteAuth.middleware');

// Existing super-admin protect (from original auth-service)
const { protect, restrictTo } = require('../middlewares/auth.middleware');

// ── Super-admin: list ALL institutes ─────────────────────────────────────────
router.get('/', protect, restrictTo('super_admin'), listAllInstitutes);

// ── All routes below are institute-scoped ─────────────────────────────────────
// :instituteId must match the caller's own institute (sameInstitute enforces this)
const instRouter = express.Router({ mergeParams: true });
router.use('/:instituteId', instituteProtect, sameInstitute, instRouter);

// ── Institute profile ─────────────────────────────────────────────────────────
instRouter.get('/',    getInstitute);
instRouter.patch('/',  restrictToRole('institute_admin'), updateInstitute);

// ── Stats ─────────────────────────────────────────────────────────────────────
instRouter.get('/stats',
  restrictToRole('institute_admin','principal','hod'),
  getStats
);

// ── Departments ───────────────────────────────────────────────────────────────
instRouter.get('/departments', listDepartments);

instRouter.post('/departments',
  restrictToRole('institute_admin','principal'),
  createDepartment
);

instRouter.patch('/departments/:deptId',
  restrictToRole('institute_admin','principal'),
  updateDepartment
);

// ── Members ───────────────────────────────────────────────────────────────────
// faculty & student can only view, hod sees own dept, admin/principal see all
instRouter.get('/members', listMembers);
instRouter.get('/members/:memberId', getMember);

instRouter.post('/members',
  restrictToRole('institute_admin','principal'),
  addMember
);

instRouter.patch('/members/:memberId',
  restrictToRole('institute_admin','principal','hod'),
  updateMember
);

instRouter.post('/members/:memberId/reset-password',
  restrictToRole('institute_admin'),
  resetMemberPassword
);

// ── Parent ↔ Student links ───────────────────────────────────────────────────
instRouter.post('/parent-links',
  restrictToRole('institute_admin','principal'),
  linkParentStudent
);

instRouter.get('/parent-links/parent/:parentId',
  // parent themselves OR admin/principal
  (req, res, next) => {
    const caller = req.member;
    if (
      caller.user_type === 'parent' && caller.id === req.params.parentId ||
      ['institute_admin','principal'].includes(caller.user_type)
    ) return next();
    return res.status(403).json({ message: 'Access denied' });
  },
  getStudentsForParent
);

instRouter.get('/parent-links/student/:studentId',
  // student themselves, their parent, OR admin/principal
  (req, res, next) => {
    const caller = req.member;
    if (
      caller.id === req.params.studentId ||
      ['institute_admin','principal','hod','faculty'].includes(caller.user_type)
    ) return next();
    return res.status(403).json({ message: 'Access denied' });
  },
  getParentsForStudent
);

module.exports = router;

