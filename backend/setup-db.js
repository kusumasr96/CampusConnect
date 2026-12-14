const { Client } = require('pg');
const fs = require('fs');
const path = require('path');
require('./src/config/loadEnv');

async function setup() {
  const databaseUrl = process.env.DATABASE_URL;
  const dbName = process.env.DB_NAME || 'campusconnect_db';
  let adminClient;
  let databaseClient;

  try {
    if (databaseUrl) {
      databaseClient = new Client({ connectionString: databaseUrl });
      await databaseClient.connect();
      await applySchema(databaseClient);
      const { rows } = await databaseClient.query('SELECT current_database() AS database_name');
      console.log(`Database "${rows[0].database_name}" schema is ready.`);
      return;
    }

    const maintenanceConfig = {
      user: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || undefined,
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT || 5432),
      database: 'postgres',
    };
    adminClient = new Client(maintenanceConfig);
    await adminClient.connect();
    console.log('Connected to PostgreSQL server...');

    const res = await adminClient.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [dbName],
    );
    if (res.rows.length === 0) {
      await adminClient.query(`CREATE DATABASE ${quoteIdentifier(dbName)}`);
      console.log(`Database "${dbName}" created successfully!`);
    } else {
      console.log(`Database "${dbName}" already exists.`);
    }

    databaseClient = new Client({ ...maintenanceConfig, database: dbName });
    await databaseClient.connect();
    await applySchema(databaseClient);
    console.log(`Database "${dbName}" schema is ready.`);
  } catch (err) {
    console.error('Error setting up database:', err);
    process.exitCode = 1;
  } finally {
    if (databaseClient) await databaseClient.end();
    if (adminClient) await adminClient.end();
  }
}

async function applySchema(client) {
  const schema = fs.readFileSync(
    path.join(__dirname, 'src', 'db', 'schema.sql'),
    'utf8',
  );
  await client.query(schema);
}

function quoteIdentifier(identifier) {
  return `"${identifier.replace(/"/g, '""')}"`;
}

setup();