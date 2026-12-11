jest.mock('../import-authorized-records', () => ({
  importRecords: jest.fn().mockResolvedValue(6)
}));

const fs = require('fs');
const { importRecords } = require('../import-authorized-records');
const { startAuthorizedRecordsWatcher } = require('../src/utils/authorizedRecordsWatcher');

describe('authorized record CSV watcher', () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test('synchronizes at startup and after a root CSV changes', async () => {
    jest.useFakeTimers();
    let onChange;
    const watcher = {
      on: jest.fn().mockReturnThis(),
      close: jest.fn()
    };
    jest.spyOn(fs, 'watch').mockImplementation((directory, callback) => {
      onChange = callback;
      return watcher;
    });

    const stop = await startAuthorizedRecordsWatcher();
    expect(importRecords).toHaveBeenCalledTimes(1);
    onChange('change', 'teacher.csv');
    jest.advanceTimersByTime(500);
    expect(importRecords).toHaveBeenCalledTimes(2);

    await Promise.resolve();
    await Promise.resolve();
    stop();
    expect(watcher.close).toHaveBeenCalledTimes(1);
  });

  test('skips synchronization with a warning when a CSV file is missing', async () => {
    importRecords.mockClear();
    jest.spyOn(fs, 'existsSync').mockReturnValue(false);
    const warning = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const watcher = {
      on: jest.fn().mockReturnThis(),
      close: jest.fn()
    };
    jest.spyOn(fs, 'watch').mockReturnValue(watcher);

    const stop = await startAuthorizedRecordsWatcher();

    expect(importRecords).not.toHaveBeenCalled();
    expect(warning).toHaveBeenCalledWith(
      expect.stringContaining('Skipping authorized records CSV sync; missing file(s):'),
    );
    stop();
    expect(watcher.close).toHaveBeenCalled();
  });
});
