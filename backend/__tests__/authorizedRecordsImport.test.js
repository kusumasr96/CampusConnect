jest.mock('../src/db', () => ({
  pool: { connect: jest.fn() }
}));

const fs = require('fs');
const os = require('os');
const path = require('path');
const db = require('../src/db');
const { importRecords } = require('../import-authorized-records');

describe('authorized record CSV synchronization', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('upserts active records and deactivates missing records for the synchronized role', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'campusconnect-csv-'));
    const csvPath = path.join(directory, 'teacher.csv');
    fs.writeFileSync(
      csvPath,
      'name,email,usn_or_employee_id\nExample Teacher,Teacher@Example.edu,emp-001\n',
    );
    const recordId = '11111111-1111-4111-8111-111111111111';
    const client = {
      query: jest.fn()
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({ rows: [{ id: recordId }] })
        .mockResolvedValueOnce({ rows: [{ id: recordId }] })
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({}),
      release: jest.fn()
    };
    db.pool.connect.mockResolvedValueOnce(client);

    try {
      const count = await importRecords([csvPath], { syncMissing: true });

      expect(count).toBe(1);
      expect(client.query).toHaveBeenCalledWith(
        expect.stringContaining('pg_advisory_xact_lock'),
        ['campusconnect-authorized-records-csv-sync'],
      );
      expect(client.query).toHaveBeenCalledWith(
        expect.stringContaining('LOWER(usn_or_employee_id)'),
        ['teacher@example.edu', 'EMP-001'],
      );
      expect(client.query).toHaveBeenCalledWith(
        expect.stringContaining('is_active = FALSE'),
        ['Teacher', [recordId]],
      );
      expect(client.query).toHaveBeenCalledWith('COMMIT');
      expect(client.release).toHaveBeenCalled();
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
});
