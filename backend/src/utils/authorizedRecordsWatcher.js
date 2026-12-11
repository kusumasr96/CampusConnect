const fs = require('fs');
const path = require('path');
const { importRecords } = require('../../import-authorized-records');

const csvFilenames = ['student.csv', 'teacher.csv', 'admin.csv'];

function startAuthorizedRecordsWatcher() {
  const directory = path.resolve(__dirname, '../..');
  const csvPaths = csvFilenames.map((filename) => path.join(__dirname, '../..', filename));
  const watchedFilenames = new Set(csvFilenames);
  let watcher;
  let timer;
  let syncing = false;
  let pendingSync = false;
  let stopped = false;

  const synchronize = async () => {
    if (stopped) return;
    if (syncing) {
      pendingSync = true;
      return;
    }

    syncing = true;
    do {
      pendingSync = false;
      try {
        const missingFiles = csvPaths.filter((csvPath) => !fs.existsSync(csvPath));
        if (missingFiles.length > 0) {
          console.warn(
            `Skipping authorized records CSV sync; missing file(s): ${missingFiles.join(', ')}`,
          );
          continue;
        }

        const count = await importRecords(csvPaths, { syncMissing: true });
        console.log(`Synchronized ${count} authorized records from CSV files.`);
      } catch (error) {
        console.error('Authorized records CSV sync failed:', error.message);
      }
    } while (pendingSync && !stopped);
    syncing = false;
  };

  const scheduleSync = () => {
    if (stopped) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      synchronize();
    }, 500);
  };

  try {
    watcher = fs.watch(directory, (eventType, filename) => {
      const changedFilename = filename && filename.toString().toLowerCase();
      if (!changedFilename || watchedFilenames.has(changedFilename)) scheduleSync();
    });
    watcher.on('error', (error) => {
      console.error('Authorized records CSV watcher error:', error.message);
    });
  } catch (error) {
    console.error('Unable to watch authorized records CSV files:', error.message);
  }

  return synchronize().then(() => () => {
    stopped = true;
    clearTimeout(timer);
    if (watcher) watcher.close();
  });
}

module.exports = { startAuthorizedRecordsWatcher };
