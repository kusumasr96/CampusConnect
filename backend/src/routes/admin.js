const express = require('express');
const adminController = require('../controllers/adminController');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
const { createUploadMiddleware } = require('../middleware/upload');

const router = express.Router();
const defaultImageTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
const imageTypes = adminController.imageTypes instanceof Set || Array.isArray(adminController.imageTypes)
  ? adminController.imageTypes
  : defaultImageTypes;
const timetableUpload = createUploadMiddleware(
  'file',
  new Set(['application/pdf', ...imageTypes]),
  20 * 1024 * 1024
);

router.use(authenticateToken, authorizeRoles('Admin'));
router.get('/users', adminController.getUsers);
router.get('/messages', adminController.getMessages);
router.delete('/messages/:messageId', adminController.deleteMessage);
router.get('/notifications/broadcasts', adminController.getBroadcasts);
router.delete('/notifications/broadcasts/:broadcastId', adminController.deleteBroadcast);
router.post('/notifications/broadcast', adminController.broadcastNotification);
router.get('/timetables', adminController.getAdminTimetableUploads);
router.post('/timetables', timetableUpload, adminController.createTimetableUpload);
router.delete('/timetables/:timetableId', adminController.deleteTimetableUpload);

module.exports = router;
