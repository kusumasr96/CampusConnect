const express = require('express');
const adminController = require('../controllers/adminController');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

const router = express.Router();
router.get('/exams', authenticateToken, authorizeRoles('Student', 'Teacher'), adminController.getExamTimetables);
router.get('/', authenticateToken, authorizeRoles('Student', 'Teacher'), adminController.getTimetableUploads);

module.exports = router;
