jest.mock('../src/db', () => ({
  query: jest.fn(),
  pool: { connect: jest.fn() }
}));

const db = require('../src/db');
const scheduleController = require('../src/controllers/scheduleController');

const createResponse = () => ({
  status: jest.fn().mockReturnThis(),
  json: jest.fn().mockReturnThis()
});

describe('schedule teacher assignments', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('assigns the selected teacher to a newly created class timetable slot', async () => {
    const scheduleId = '44444444-4444-4444-8444-444444444444';
    const teacherId = '33333333-3333-4333-8333-333333333333';
    const client = {
      query: jest.fn()
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: '55555555-5555-4555-8555-555555555555' }] })
        .mockResolvedValueOnce({ rowCount: 0, rows: [] })
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: teacherId }] })
        .mockResolvedValueOnce({ rows: [{ id: scheduleId, type: 'class' }] })
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({}),
      release: jest.fn()
    };
    db.pool.connect.mockResolvedValueOnce(client);
    const req = {
      body: {
        type: 'class',
        title: 'Mathematics',
        date: '2026-12-08',
        startTime: '10:00',
        endTime: '11:00',
        roomId: '55555555-5555-4555-8555-555555555555',
        teacherId
      }
    };
    const res = createResponse();

    await scheduleController.createScheduleEntry(req, res);

    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO invigilators'),
      [scheduleId, teacherId]
    );
    expect(client.query).toHaveBeenCalledWith('COMMIT');
    expect(res.status).toHaveBeenCalledWith(201);
  });

  test('rejects assigning a teacher to a non-class schedule entry', async () => {
    const req = {
      body: {
        type: 'exam',
        title: 'Final exam',
        date: '2026-12-08',
        startTime: '10:00',
        endTime: '11:00',
        roomId: '55555555-5555-4555-8555-555555555555',
        teacherId: '33333333-3333-4333-8333-333333333333'
      }
    };
    const res = createResponse();

    await scheduleController.createScheduleEntry(req, res);

    expect(db.pool.connect).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
  });
});
