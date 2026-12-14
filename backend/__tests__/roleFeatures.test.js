jest.mock('../src/db', () => ({
  query: jest.fn()
}));
jest.mock('../src/utils/cloudinary', () => ({
  uploadBuffer: jest.fn(),
  deleteAsset: jest.fn(),
  deleteAssetByUrl: jest.fn().mockResolvedValue({ result: 'ok' })
}));

const db = require('../src/db');
const adminController = require('../src/controllers/adminController');
const eventsController = require('../src/controllers/eventsController');
const messagesController = require('../src/controllers/messagesController');
const postsController = require('../src/controllers/postsController');
const profileController = require('../src/controllers/profileController');
const { uploadBuffer, deleteAssetByUrl } = require('../src/utils/cloudinary');

const createResponse = () => ({
  status: jest.fn().mockReturnThis(),
  json: jest.fn().mockReturnThis()
});

describe('role-based feature controllers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('does not send a message when no teacher-created participant thread exists', async () => {
    db.query.mockResolvedValueOnce({ rowCount: 0, rows: [] });
    const req = {
      params: { conversationId: '11111111-1111-4111-8111-111111111111' },
      body: { text: 'Hello' },
      user: { id: '22222222-2222-4222-8222-222222222222', role: 'Student' }
    };
    const res = createResponse();

    await messagesController.createMessage(req, res);

    expect(db.query).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({
      error: 'Teacher-initiated conversation not found'
    });
  });

  test('allows an admin to delete a post they do not own', async () => {
    const postId = '11111111-1111-4111-8111-111111111111';
    const adminId = '22222222-2222-4222-8222-222222222222';
    db.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: postId }] });
    const req = { params: { postId }, user: { id: adminId, role: 'Admin' } };
    const res = createResponse();

    await postsController.deletePost(req, res);

    expect(db.query.mock.calls[0][1]).toEqual([postId, true, adminId]);
    expect(res.json).toHaveBeenCalledWith({ message: 'Post deleted' });
  });

  test('notifies the student when a teacher sends a message', async () => {
    const conversationId = '11111111-1111-4111-8111-111111111111';
    const studentId = '22222222-2222-4222-8222-222222222222';
    const teacherId = '33333333-3333-4333-8333-333333333333';
    const message = {
      id: '44444444-4444-4444-8444-444444444444',
      conversation_id: conversationId,
      sender_id: teacherId,
      text: 'Please check the event details',
      sent_at: '2026-11-22T12:00:00.000Z',
      sender_username: 'Teacher'
    };
    const notification = {
      id: '55555555-5555-4555-8555-555555555555',
      user_id: studentId,
      type: 'NEW_MESSAGE',
      message: 'New message from Teacher',
      is_read: false,
      conversationId,
      created_at: '2026-11-22T12:00:00.000Z'
    };
    const io = {
      to: jest.fn().mockReturnValue({ emit: jest.fn() })
    };
    db.query
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: conversationId, student_id: studentId, teacher_id: teacherId }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [message] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [notification] });
    const req = {
      params: { conversationId },
      body: { text: message.text },
      user: { id: teacherId, username: 'Teacher', role: 'Teacher' },
      app: { get: jest.fn().mockReturnValue(io) }
    };
    const res = createResponse();

    await messagesController.createMessage(req, res);

    expect(db.query).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('INSERT INTO notifications'),
      [studentId, 'New message from Teacher', conversationId, message.id]
    );
    expect(io.to).toHaveBeenCalledWith(`user_${studentId}`);
    const room = io.to.mock.results[0].value;
    expect(room.emit).toHaveBeenCalledWith('receive_message', message);
    expect(room.emit).toHaveBeenCalledWith('new_notification', notification);
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith(message);
  });

  test('returns conversation IDs with message notifications', async () => {
    const userId = '22222222-2222-4222-8222-222222222222';
    const notifications = [{
      id: '55555555-5555-4555-8555-555555555555',
      type: 'NEW_MESSAGE',
      message: 'New message from Teacher',
      is_read: false,
      conversationId: '11111111-1111-4111-8111-111111111111',
      created_at: '2026-11-22T12:00:00.000Z'
    }];
    db.query
      .mockResolvedValueOnce({ rows: notifications })
      .mockResolvedValueOnce({ rows: [{ unread_count: 1 }] });
    const req = { user: { id: userId } };
    const res = createResponse();

    await adminController.getNotifications(req, res);

    expect(db.query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('conversation_id AS "conversationId"'),
      [userId]
    );
    expect(res.json).toHaveBeenCalledWith({ notifications, unreadCount: 1 });
  });

  test('sends and records a broadcast under one deletable ID', async () => {
    const notification = {
      id: '66666666-6666-4666-8666-666666666666',
      user_id: '22222222-2222-4222-8222-222222222222',
      type: 'COLLEGE_BROADCAST',
      message: 'Campus will be closed tomorrow',
      is_read: false,
      broadcast_id: '11111111-1111-4111-8111-111111111111',
      created_at: '2026-11-22T12:00:00.000Z'
    };
    const io = { to: jest.fn().mockReturnValue({ emit: jest.fn() }) };
    db.query.mockResolvedValueOnce({ rowCount: 1, rows: [notification] });
    const req = {
      body: { message: notification.message },
      app: { get: jest.fn().mockReturnValue(io) }
    };
    const res = createResponse();

    await adminController.broadcastNotification(req, res);

    expect(db.query.mock.calls[0][0]).toContain('broadcast_id');
    expect(db.query.mock.calls[0][1]).toEqual([notification.message, expect.any(String)]);
    expect(io.to).toHaveBeenCalledWith(`user_${notification.user_id}`);
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith({ deliveredCount: 1, broadcastId: expect.any(String) });
  });

  test('deletes every recipient copy of an admin broadcast', async () => {
    const broadcastId = '11111111-1111-4111-8111-111111111111';
    db.query.mockResolvedValueOnce({ rowCount: 3, rows: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] });
    const req = { params: { broadcastId } };
    const res = createResponse();

    await adminController.deleteBroadcast(req, res);

    expect(db.query.mock.calls[0][0]).toContain("n.type = 'COLLEGE_BROADCAST'");
    expect(db.query.mock.calls[0][1]).toEqual([broadcastId]);
    expect(res.json).toHaveBeenCalledWith({ deletedCount: 3 });
  });

  test('paginates the admin private-message list', async () => {
    const messages = [{ id: '11111111-1111-4111-8111-111111111111' }];
    db.query.mockResolvedValueOnce({ rows: messages });
    const req = { query: { limit: '25', offset: '75' } };
    const res = createResponse();

    await adminController.getMessages(req, res);

    expect(db.query.mock.calls[0][0]).toContain('LIMIT $1 OFFSET $2');
    expect(db.query.mock.calls[0][1]).toEqual([25, 75]);
    expect(res.json).toHaveBeenCalledWith(messages);
  });

  test('stores event dates as PostgreSQL dates and returns a canonical date string', async () => {
    const createdEvent = {
      id: '33333333-3333-4333-8333-333333333333',
      date: '2026-12-08',
      start_time: '10:10:00'
    };
    uploadBuffer.mockResolvedValueOnce({ secure_url: 'https://example.com/event.pdf' });
    db.query.mockResolvedValueOnce({ rows: [createdEvent] });
    const req = {
      body: {
        title: 'Campus event',
        type: 'Cultural',
        date: '2026-12-08',
        startTime: '10:10',
        endTime: '11:10',
        venue: 'JNNCE',
        branch: 'CSE'
      },
      file: { mimetype: 'application/pdf', buffer: Buffer.from('%PDF-1.7') },
      user: { id: '22222222-2222-4222-8222-222222222222' }
    };
    const res = createResponse();

    await eventsController.createEvent(req, res);

    expect(db.query.mock.calls[0][0]).toContain('VALUES ($1, $2, $3::date');
    expect(db.query.mock.calls[0][0]).toContain('venue, branch, description');
    expect(db.query.mock.calls[0][0]).toContain("TO_CHAR(date, 'YYYY-MM-DD') AS date");
    expect(db.query.mock.calls[0][1][2]).toBe('2026-12-08');
    expect(db.query.mock.calls[0][1][6]).toBe('CSE');
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith(createdEvent);
  });

  test('deletes a private message and its linked notifications', async () => {
    const messageId = '22222222-2222-4222-8222-222222222222';
    db.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: messageId }] });
    const req = { params: { messageId } };
    const res = createResponse();

    await adminController.deleteMessage(req, res);

    expect(db.query).toHaveBeenCalledWith('DELETE FROM messages WHERE id = $1 RETURNING id', [messageId]);
    expect(res.json).toHaveBeenCalledWith({ message: 'Message deleted' });
  });

  test('cleans up an event brochure before deleting the event', async () => {
    const eventId = '33333333-3333-4333-8333-333333333333';
    const brochureUrl = 'https://res.cloudinary.com/test/raw/upload/v123/campusconnect/events/event.pdf';
    db.query
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: eventId, brochure_url: brochureUrl }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: eventId }] });
    const req = { params: { eventId } };
    const res = createResponse();

    await eventsController.deleteEvent(req, res);

    expect(deleteAssetByUrl).toHaveBeenCalledWith(brochureUrl, 'raw');
    expect(db.query.mock.calls[1]).toEqual([
      'DELETE FROM events WHERE id = $1 RETURNING id',
      [eventId]
    ]);
    expect(res.json).toHaveBeenCalledWith({ message: 'Event deleted' });
  });

  test('cleans up a timetable asset before deleting the timetable', async () => {
    const timetableId = '44444444-4444-4444-8444-444444444444';
    const fileUrl = 'https://res.cloudinary.com/test/image/upload/v123/campusconnect/timetables/file.png';
    db.query
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: timetableId, file_url: fileUrl, file_type: 'image/png' }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: timetableId }] });
    const req = { params: { timetableId } };
    const res = createResponse();

    await adminController.deleteTimetableUpload(req, res);

    expect(deleteAssetByUrl).toHaveBeenCalledWith(fileUrl, 'image');
    expect(res.json).toHaveBeenCalledWith({ message: 'Timetable deleted' });
  });

  test('saves timetable type and branch without semester or batch values', async () => {
    const timetable = {
      id: '55555555-5555-4555-8555-555555555555',
      title: 'Robotics exams',
      type: 'exam',
      branch: 'Robotics',
      file_url: 'https://example.com/timetable.pdf',
      file_type: 'application/pdf'
    };
    uploadBuffer.mockResolvedValueOnce({ secure_url: timetable.file_url });
    db.query.mockResolvedValueOnce({ rows: [timetable] });
    const req = {
      body: { title: timetable.title, type: timetable.type, branch: timetable.branch },
      file: { mimetype: 'application/pdf', buffer: Buffer.from('%PDF-1.7') },
      user: { id: '22222222-2222-4222-8222-222222222222' }
    };
    const res = createResponse();

    await adminController.createTimetableUpload(req, res);

    expect(db.query.mock.calls[0][0]).toContain('(title, type, branch, file_url');
    expect(db.query.mock.calls[0][0]).not.toContain('batch_year');
    expect(db.query.mock.calls[0][1]).toEqual([
      timetable.title,
      timetable.type,
      timetable.branch,
      timetable.file_url,
      'application/pdf',
      req.user.id
    ]);
    expect(res.status).toHaveBeenCalledWith(201);
  });

  test('filters normal timetable results by class and branch and excludes exams', async () => {
    const rows = [{ id: '66666666-6666-4666-8666-666666666666', type: 'class', branch: 'CSE' }];
    db.query.mockResolvedValueOnce({ rows });
    const req = { query: { type: 'class', branch: 'CSE' } };
    const res = createResponse();

    await adminController.getTimetableUploads(req, res);

    expect(db.query.mock.calls[0][0]).toContain("type <> 'exam'");
    expect(db.query.mock.calls[0][0]).toContain('branch = $2');
    expect(db.query.mock.calls[0][1]).toEqual(['class', 'CSE']);
    expect(res.json).toHaveBeenCalledWith(rows);
  });

  test('allows teachers to view student profiles but not other roles', async () => {
    const userId = '77777777-7777-4777-8777-777777777777';
    const profile = { id: userId, username: 'Student', role: 'Student', section: 'B', semester: 6 };
    db.query.mockResolvedValueOnce({ rowCount: 1, rows: [profile] });
    const req = {
      params: { userId },
      user: { id: '88888888-8888-4888-8888-888888888888', role: 'Teacher' }
    };
    const res = createResponse();

    await profileController.getUserProfile(req, res);

    expect(db.query.mock.calls[0][1]).toEqual([userId, ['Student'], 'Teacher']);
    expect(db.query.mock.calls[0][0]).toContain("u.role = ANY($2::text[])");
    expect(res.json).toHaveBeenCalledWith(profile);
  });

  test('allows admins to view student and teacher profiles', async () => {
    const userId = '99999999-9999-4999-8999-999999999999';
    const profile = { id: userId, username: 'Teacher', role: 'Teacher' };
    db.query.mockResolvedValueOnce({ rowCount: 1, rows: [profile] });
    const req = {
      params: { userId },
      user: { id: '88888888-8888-4888-8888-888888888888', role: 'Admin' }
    };
    const res = createResponse();

    await profileController.getUserProfile(req, res);

    expect(db.query.mock.calls[0][1]).toEqual([userId, ['Student', 'Teacher'], 'Admin']);
    expect(res.json).toHaveBeenCalledWith(profile);
  });

  test('rejects profile viewing by students', async () => {
    const req = {
      params: { userId: '77777777-7777-4777-8777-777777777777' },
      user: { id: '88888888-8888-4888-8888-888888888888', role: 'Student' }
    };
    const res = createResponse();

    await profileController.getUserProfile(req, res);

    expect(db.query).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });

  test('persists student profile edits', async () => {
    const updatedProfile = {
      id: '77777777-7777-4777-8777-777777777777',
      username: 'Student Updated',
      section: 'B',
      semester: 6,
      year_of_joining: 2022
    };
    db.query.mockResolvedValueOnce({ rowCount: 1, rows: [updatedProfile] });
    const req = {
      body: { username: 'Student Updated', section: 'B', semester: '6', yearOfJoining: '2022' },
      user: { id: updatedProfile.id, role: 'Student' }
    };
    const res = createResponse();

    await profileController.updateStudentProfile(req, res);

    expect(db.query.mock.calls[0][0]).toContain('SET username = $1, section = $2, semester = $3, year_of_joining = $4');
    expect(db.query.mock.calls[0][1]).toEqual(['Student Updated', 'B', 6, 2022, updatedProfile.id]);
    expect(res.json).toHaveBeenCalledWith(updatedProfile);
  });
});
