const { randomUUID } = require('crypto');
const db = require('../db');
const { uploadBuffer, deleteAsset, deleteAssetByUrl } = require('../utils/cloudinary');
const { branchSet: branches } = require('../utils/branches');

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const timetableTypes = new Set(['exam', 'test', 'class']);
const imageTypes = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);

const validUploadContent = (file) => {
  const buffer = file.buffer;
  if (file.mimetype === 'application/pdf') {
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (file.mimetype === 'image/jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (file.mimetype === 'image/png') {
    return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (file.mimetype === 'image/gif') {
    return /^GIF8[79]a$/.test(buffer.subarray(0, 6).toString('ascii'));
  }
  if (file.mimetype === 'image/webp') {
    return buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  return false;
};

exports.getUsers = async (req, res) => {
  try {
    const result = await db.query(
      `SELECT u.id, u.username, u.college_email, u.role, u.avatar_url, u.is_active, u.created_at,
              ar.section, ar.branch, ar.semester
       FROM users u
       LEFT JOIN authorized_records ar ON ar.id = u.record_id
       ORDER BY u.created_at DESC, u.username`
    );
    return res.json(result.rows);
  } catch (error) {
    console.error('Admin User Directory Error:', error);
    return res.status(500).json({ error: 'Failed to fetch user directory' });
  }
};

exports.getBroadcasts = async (req, res) => {
  try {
    const result = await db.query(
      `SELECT COALESCE(broadcast_id, MIN(id::text)::uuid) AS id,
              message, MIN(created_at) AS created_at, COUNT(*)::int AS recipient_count
       FROM notifications
       WHERE type = 'COLLEGE_BROADCAST'
       GROUP BY broadcast_id, message,
                CASE WHEN broadcast_id IS NULL THEN created_at END
       ORDER BY MIN(created_at) DESC`
    );
    return res.json(result.rows);
  } catch (error) {
    console.error('Admin Broadcast List Error:', error);
    return res.status(500).json({ error: 'Failed to fetch broadcasts' });
  }
};

exports.deleteBroadcast = async (req, res) => {
  const { broadcastId } = req.params;
  if (!uuidPattern.test(broadcastId || '')) {
    return res.status(400).json({ error: 'Invalid broadcast ID' });
  }

  try {
    const result = await db.query(
      `DELETE FROM notifications n
       WHERE n.type = 'COLLEGE_BROADCAST'
         AND (
           n.broadcast_id = $1
           OR (
             n.broadcast_id IS NULL
             AND EXISTS (
               SELECT 1
               FROM notifications original
               WHERE original.id = $1
                 AND original.type = 'COLLEGE_BROADCAST'
                 AND original.broadcast_id IS NULL
                 AND original.message = n.message
                 AND original.created_at = n.created_at
             )
           )
         )
       RETURNING n.id`,
      [broadcastId]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Broadcast not found' });
    }
    return res.json({ deletedCount: result.rowCount });
  } catch (error) {
    console.error('Delete Admin Broadcast Error:', error);
    return res.status(500).json({ error: 'Failed to delete broadcast' });
  }
};

exports.broadcastNotification = async (req, res) => {
  const { message } = req.body;
  if (typeof message !== 'string' || !message.trim() || message.trim().length > 2000) {
    return res.status(400).json({ error: 'Notification must contain 1 to 2,000 characters' });
  }

  try {
    const broadcastId = randomUUID();
    const result = await db.query(
      `INSERT INTO notifications (user_id, type, message, broadcast_id)
       SELECT id, 'COLLEGE_BROADCAST', $1, $2
       FROM users
       WHERE role IN ('Student', 'Teacher') AND is_active = TRUE
       RETURNING id, user_id, type, message, is_read, broadcast_id, created_at`,
      [message.trim(), broadcastId]
    );
    const io = req.app && req.app.get('socketio');
    if (io) {
      for (const notification of result.rows) {
        io.to(`user_${notification.user_id}`).emit('new_notification', notification);
      }
    }
    return res.status(201).json({ deliveredCount: result.rowCount, broadcastId });
  } catch (error) {
    console.error('Broadcast Notification Error:', error);
    return res.status(500).json({ error: 'Failed to broadcast notification' });
  }
};

exports.getMessages = async (req, res) => {
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 50, 1), 100);
  const offset = Math.max(Number.parseInt(req.query.offset, 10) || 0, 0);
  try {
    const result = await db.query(
      `SELECT m.id, m.conversation_id, m.sender_id, m.text, m.sent_at,
              sender.username AS sender_username,
              CASE WHEN m.sender_id = c.teacher_id THEN s.username ELSE t.username END AS recipient_username
       FROM messages m
       JOIN conversations c ON c.id = m.conversation_id
       JOIN users sender ON sender.id = m.sender_id
       JOIN users s ON s.id = c.student_id
       JOIN users t ON t.id = c.teacher_id
       ORDER BY m.sent_at DESC, m.id DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );
    return res.json(result.rows);
  } catch (error) {
    console.error('Admin Message List Error:', error);
    return res.status(500).json({ error: 'Failed to fetch messages' });
  }
};

exports.deleteMessage = async (req, res) => {
  const { messageId } = req.params;
  if (!uuidPattern.test(messageId || '')) {
    return res.status(400).json({ error: 'Invalid message ID' });
  }

  try {
    const result = await db.query(
      'DELETE FROM messages WHERE id = $1 RETURNING id',
      [messageId]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Message not found' });
    }
    return res.json({ message: 'Message deleted' });
  } catch (error) {
    console.error('Delete Admin Message Error:', error);
    return res.status(500).json({ error: 'Failed to delete message' });
  }
};

exports.createTimetableUpload = async (req, res) => {
  const { title, type, branch } = req.body;
  if (typeof title !== 'string' || !title.trim() || title.trim().length > 150) {
    return res.status(400).json({ error: 'Title must contain 1 to 150 characters' });
  }
  if (!timetableTypes.has(type)) {
    return res.status(400).json({ error: 'Type must be exam, test, or class' });
  }
  if (!branches.has(branch)) {
    return res.status(400).json({ error: 'Select a valid branch' });
  }
  if (!req.file || !validUploadContent(req.file)) {
    return res.status(400).json({ error: 'Upload a valid PDF or image timetable' });
  }

  const resourceType = req.file.mimetype.startsWith('image/') ? 'image' : 'raw';
  let uploadedAsset;
  try {
    uploadedAsset = await uploadBuffer(req.file, 'campusconnect/timetables', resourceType);
    const result = await db.query(
      `INSERT INTO timetable_uploads
         (title, type, branch, file_url, file_type, uploaded_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, title, type, branch, file_url, file_type, created_at`,
      [
        title.trim(),
        type,
        branch,
        uploadedAsset.secure_url,
        req.file.mimetype,
        req.user.id
      ]
    );
    return res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Timetable Upload Error:', error);
    if (uploadedAsset) {
      try {
        await deleteAsset(uploadedAsset, resourceType);
      } catch (cleanupError) {
        console.error('Failed to clean up uploaded timetable:', cleanupError);
      }
    }
    return res.status(500).json({ error: 'Failed to upload timetable' });
  }
};

const listTimetableUploads = async (req, res, { includeExams = false, examOnly = false } = {}) => {
  const { type, branch } = req.query;
  if (type && (!timetableTypes.has(type) || (!includeExams && type === 'exam'))) {
    return res.status(400).json({ error: 'Type must be class or test' });
  }
  if (branch && !branches.has(branch)) {
    return res.status(400).json({ error: 'Select a valid branch' });
  }

  const values = [];
  const filters = [];
  if (examOnly) {
    filters.push("type = 'exam'");
  } else if (!includeExams) {
    filters.push("type <> 'exam'");
  }
  if (type) {
    values.push(type);
    filters.push(`type = $${values.length}`);
  }
  if (branch) {
    values.push(branch);
    filters.push(`branch = $${values.length}`);
  }

  try {
    const result = await db.query(
      `SELECT id, title, type, branch, file_url, file_type, created_at
       FROM timetable_uploads
       WHERE ${filters.length ? filters.join(' AND ') : 'TRUE'}
       ORDER BY branch NULLS LAST, created_at DESC`,
      values
    );
    return res.json(result.rows);
  } catch (error) {
    console.error('Timetable List Error:', error);
    return res.status(500).json({ error: 'Failed to fetch timetable uploads' });
  }
};

exports.getTimetableUploads = (req, res) => listTimetableUploads(req, res);
exports.getExamTimetables = (req, res) => listTimetableUploads(req, res, { examOnly: true });
exports.getAdminTimetableUploads = (req, res) => listTimetableUploads(req, res, { includeExams: true });

exports.deleteTimetableUpload = async (req, res) => {
  const { timetableId } = req.params;
  if (!uuidPattern.test(timetableId || '')) {
    return res.status(400).json({ error: 'Invalid timetable ID' });
  }

  try {
    const existing = await db.query(
      'SELECT id, file_url, file_type FROM timetable_uploads WHERE id = $1',
      [timetableId]
    );
    if (existing.rowCount === 0) {
      return res.status(404).json({ error: 'Timetable not found' });
    }

    const resourceType = existing.rows[0].file_type.startsWith('image/') ? 'image' : 'raw';
    await deleteAssetByUrl(existing.rows[0].file_url, resourceType);
    const result = await db.query(
      'DELETE FROM timetable_uploads WHERE id = $1 RETURNING id',
      [timetableId]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Timetable not found' });
    }
    return res.json({ message: 'Timetable deleted' });
  } catch (error) {
    console.error('Delete Timetable Error:', error);
    return res.status(500).json({ error: 'Failed to delete timetable' });
  }
};

exports.getNotifications = async (req, res) => {
  try {
    const [notifications, count] = await Promise.all([
      db.query(
        `SELECT id, type, message, is_read, conversation_id AS "conversationId", created_at
         FROM notifications
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 50`,
        [req.user.id]
      ),
      db.query(
        'SELECT COUNT(*)::int AS unread_count FROM notifications WHERE user_id = $1 AND is_read = FALSE',
        [req.user.id]
      )
    ]);
    return res.json({ notifications: notifications.rows, unreadCount: count.rows[0].unread_count });
  } catch (error) {
    console.error('Notification List Error:', error);
    return res.status(500).json({ error: 'Failed to fetch notifications' });
  }
};

exports.markNotificationRead = async (req, res) => {
  const { notificationId } = req.params;
  if (!uuidPattern.test(notificationId)) {
    return res.status(400).json({ error: 'Invalid notification ID' });
  }

  try {
    const result = await db.query(
      `UPDATE notifications
       SET is_read = TRUE
       WHERE id = $1 AND user_id = $2
       RETURNING id`,
      [notificationId, req.user.id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Notification not found' });
    }
    return res.json({ message: 'Notification marked as read' });
  } catch (error) {
    console.error('Mark Notification Read Error:', error);
    return res.status(500).json({ error: 'Failed to update notification' });
  }
};

module.exports.imageTypes = imageTypes;
