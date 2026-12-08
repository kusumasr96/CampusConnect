jest.mock('../src/db', () => ({
  query: jest.fn(),
  pool: { connect: jest.fn() }
}));

const db = require('../src/db');
const attendanceController = require('../src/controllers/attendanceController');

const createResponse = () => ({
  status: jest.fn().mockReturnThis(),
  json: jest.fn().mockReturnThis()
});

describe('timetable-linked attendance', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('lists only class timetable slots assigned to the logged-in teacher', async () => {
    const slots = [{ timetable_id: '11111111-1111-4111-8111-111111111111' }];
    db.query.mockResolvedValueOnce({ rows: slots });
    const req = { user: { id: '22222222-2222-4222-8222-222222222222' } };
    const res = createResponse();

    await attendanceController.getTeacherTimetableSlots(req, res);

    expect(db.query.mock.calls[0][0]).toContain("s.type = 'class'");
    expect(db.query.mock.calls[0][0]).toContain('JOIN invigilators i ON i.schedule_id = s.id');
    expect(db.query.mock.calls[0][1]).toEqual([req.user.id]);
    expect(res.json).toHaveBeenCalledWith(slots);
  });

  test('does not let a teacher create a roster from another teacher’s slot', async () => {
    const client = {
      query: jest.fn()
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({ rowCount: 0, rows: [] })
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({}),
      release: jest.fn()
    };
    db.pool.connect.mockResolvedValueOnce(client);
    const req = {
      body: {
        timetable_id: '11111111-1111-4111-8111-111111111111',
        subject: 'Mathematics',
        studentIds: ['33333333-3333-4333-8333-333333333333']
      },
      user: { id: '22222222-2222-4222-8222-222222222222' }
    };
    const res = createResponse();

    await attendanceController.createTeacherClass(req, res);

    expect(client.query).toHaveBeenCalledWith('ROLLBACK');
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ error: 'Assigned timetable class slot not found' });
    expect(client.release).toHaveBeenCalled();
  });

  test('notifies a student when saved attendance crosses below 75 percent', async () => {
    const studentId = '33333333-3333-4333-8333-333333333333';
    const sessionId = '44444444-4444-4444-8444-444444444444';
    const notification = {
      id: '55555555-5555-4555-8555-555555555555',
      user_id: studentId,
      type: 'LOW_ATTENDANCE',
      message: 'Your attendance in Mathematics dropped to 66.67% (2/3 classes), below 75%.',
      is_read: false,
      attendance_session_id: sessionId
    };
    const client = {
      query: jest.fn()
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [{
            id: '66666666-6666-4666-8666-666666666666',
            subject: 'Mathematics',
            start_time: '10:00',
            end_time: '11:00'
          }]
        })
        .mockResolvedValueOnce({ rows: [{ student_id: studentId }] })
        .mockResolvedValueOnce({ rows: [{ student_id: studentId, total_classes: 2, attended_classes: 2 }] })
        .mockResolvedValueOnce({ rows: [{ id: sessionId, session_date: '2026-12-08' }] })
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({
          rows: [{
            student_id: studentId,
            total_classes: 3,
            attended_classes: 2,
            attendance_percentage: 66.67
          }]
        })
        .mockResolvedValueOnce({ rows: [notification] })
        .mockResolvedValueOnce({}),
      release: jest.fn()
    };
    db.pool.connect.mockResolvedValueOnce(client);
    const emit = jest.fn();
    const io = { to: jest.fn().mockReturnValue({ emit }) };
    const req = {
      params: { classId: '66666666-6666-4666-8666-666666666666' },
      body: {
        session_date: '2026-12-08',
        records: [{ student_id: studentId, status: 'ABSENT' }]
      },
      user: { id: '22222222-2222-4222-8222-222222222222' },
      app: { get: jest.fn().mockReturnValue(io) }
    };
    const res = createResponse();

    await attendanceController.saveTeacherSession(req, res);

    expect(client.query.mock.calls.some(([sql]) => sql.includes('ON CONFLICT DO NOTHING'))).toBe(true);
    expect(client.query).toHaveBeenCalledWith('COMMIT');
    expect(io.to).toHaveBeenCalledWith(`user_${studentId}`);
    expect(emit).toHaveBeenCalledWith('new_notification', notification);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      message: 'Attendance saved successfully',
      session: expect.objectContaining({ session_date: '2026-12-08' })
    }));
    expect(client.release).toHaveBeenCalled();
  });

  test('rejects duplicate or invalid roster IDs before opening a transaction', async () => {
    const req = {
      body: {
        timetable_id: '11111111-1111-4111-8111-111111111111',
        subject: 'Mathematics',
        studentIds: [
          '33333333-3333-4333-8333-333333333333',
          '33333333-3333-4333-8333-333333333333'
        ]
      },
      user: { id: '22222222-2222-4222-8222-222222222222' }
    };
    const res = createResponse();

    await attendanceController.createTeacherClass(req, res);

    expect(db.pool.connect).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
  });
});
