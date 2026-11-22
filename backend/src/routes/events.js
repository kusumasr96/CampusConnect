const express = require('express');
const eventsController = require('../controllers/eventsController');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
const { createUploadMiddleware } = require('../middleware/upload');

const router = express.Router();
const brochureUpload = createUploadMiddleware(
  'brochure',
  new Set(['application/pdf']),
  15 * 1024 * 1024
);

router.get('/', authenticateToken, eventsController.getEvents);
router.post(
  '/',
  authenticateToken,
  authorizeRoles('Teacher', 'Admin'),
  brochureUpload,
  eventsController.createEvent
);
router.delete('/:eventId', authenticateToken, authorizeRoles('Admin'), eventsController.deleteEvent);

module.exports = router;
