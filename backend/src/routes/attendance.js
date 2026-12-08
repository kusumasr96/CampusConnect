const express = require('express');
const router = express.Router();
const attendanceController = require('../controllers/attendanceController');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

router.get('/teacher/timetable-slots', authenticateToken, authorizeRoles('Teacher'), attendanceController.getTeacherTimetableSlots);
router.get('/teacher/classes', authenticateToken, authorizeRoles('Teacher'), attendanceController.getTeacherClasses);
router.post('/teacher/classes', authenticateToken, authorizeRoles('Teacher'), attendanceController.createTeacherClass);
router.get('/teacher/students', authenticateToken, authorizeRoles('Teacher'), attendanceController.getTeacherStudents);
router.put('/teacher/classes/:classId/students', authenticateToken, authorizeRoles('Teacher'), attendanceController.updateTeacherRoster);
router.get('/teacher/classes/:classId/session', authenticateToken, authorizeRoles('Teacher'), attendanceController.getTeacherSession);
router.get('/teacher/classes/:classId/analytics', authenticateToken, authorizeRoles('Teacher'), attendanceController.getTeacherAnalytics);
router.post('/teacher/classes/:classId/session', authenticateToken, authorizeRoles('Teacher'), attendanceController.saveTeacherSession);
router.get('/student/summary', authenticateToken, authorizeRoles('Student'), attendanceController.getStudentSummary);

router.post('/mark', authenticateToken, authorizeRoles('Teacher'), attendanceController.markAttendance);
router.get('/subjects', authenticateToken, authorizeRoles('Teacher'), attendanceController.getTeacherSubjects);
router.get('/my-attendance', authenticateToken, authorizeRoles('Student', 'Teacher'), attendanceController.getStudentAttendance);

module.exports = router;
