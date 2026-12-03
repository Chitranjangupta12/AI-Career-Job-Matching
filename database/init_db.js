/**
 * Database Initializer and Migration Runner
 * Sets up the career_guidance PostgreSQL database, runs schema.sql and seed.sql.
 * Supports both local PostgreSQL (DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_NAME)
 * and cloud PostgreSQL (DATABASE_URL with SSL).
 */

const fs = require('fs');
const path = require('path');
const backendModules = path.resolve(__dirname, '../backend/node_modules');
const { Client } = require(fs.existsSync(path.join(backendModules, 'pg')) ? path.join(backendModules, 'pg') : 'pg');
const dotenv = require(fs.existsSync(path.join(backendModules, 'dotenv')) ? path.join(backendModules, 'dotenv') : 'dotenv');

// Load environment variables from backend/.env or root .env
const envPath = path.resolve(__dirname, '../backend/.env');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
} else {
  dotenv.config();
}

const isLocalHost = (hostname = '') => {
  const normalized = hostname.trim().toLowerCase();
  return normalized === 'localhost' || normalized === '127.0.0.1' || normalized === '::1';
};

const shouldUseSsl = (hostOrUrl, isConnectionString = false) => {
  if (process.env.DB_SSL === 'true') return true;
  if (process.env.DB_SSL === 'false') return false;

  if (isConnectionString) {
    try {
      const parsed = new URL(hostOrUrl);
      return !isLocalHost(parsed.hostname);
    } catch {
      return true;
    }
  }

  return !isLocalHost(hostOrUrl);
};

async function runMigrations(client) {
  const schemaPath = path.resolve(__dirname, 'schema.sql');
  if (fs.existsSync(schemaPath)) {
    console.log('Applying database schema from schema.sql...');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    await client.query(schemaSql);
    console.log('Database schema applied successfully.');
  }

  const seedPath = path.resolve(__dirname, 'seed.sql');
  if (fs.existsSync(seedPath)) {
    console.log('Applying seed data from seed.sql...');
    const seedSql = fs.readFileSync(seedPath, 'utf8');
    await client.query(seedSql);
    console.log('Seed data inserted successfully.');
  }

  const bankPath = path.resolve(__dirname, '../ai-service/app/data/interview_questions_bank.json');
  if (fs.existsSync(bankPath)) {
    const bankData = JSON.parse(fs.readFileSync(bankPath, 'utf8'));
    for (const q of bankData) {
      await client.query(
        `INSERT INTO interview_questions
          (role, prep_track, category, difficulty, company_tag, topic, question_text, expected_answer, key_points, explanation, follow_up_questions, is_ai_generated)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, FALSE)
         ON CONFLICT (role, category, question_text) DO NOTHING`,
        [
          q.role,
          q.prep_track || 'Technical',
          q.category,
          q.difficulty,
          q.company_tag || null,
          q.topic,
          q.question_text,
          q.expected_answer,
          JSON.stringify(q.key_points || []),
          q.explanation || '',
          JSON.stringify(q.follow_up_questions || []),
        ]
      );
    }
    console.log(`Synced ${bankData.length} interview questions.`);
  }
}

async function initializeDatabase() {
  console.log('====================================================');
  console.log('AI Career Guidance & Job Matching Database Setup');
  console.log('====================================================');

  const databaseUrl = process.env.DATABASE_URL;

  if (databaseUrl) {
    const ssl = shouldUseSsl(databaseUrl, true) ? { rejectUnauthorized: false } : false;
    console.log('Connecting to PostgreSQL via DATABASE_URL...');
    const appClient = new Client({ connectionString: databaseUrl, ssl });

    try {
      await appClient.connect();
      console.log('Connected to target PostgreSQL database.');
      await runMigrations(appClient);
      console.log('====================================================');
      console.log('Database initialization completed successfully!');
      console.log('====================================================');
    } catch (err) {
      console.error('Error initializing cloud database:', err.code || err.message);
      process.exit(1);
    } finally {
      await appClient.end().catch(() => {});
    }
    return;
  }

  const dbHost = process.env.DB_HOST || 'localhost';
  const dbPort = parseInt(process.env.DB_PORT, 10) || 5432;
  const dbUser = process.env.DB_USER || 'postgres';
  const dbPassword = process.env.DB_PASSWORD || '';
  const dbName = process.env.DB_NAME || 'career_guidance';
  const ssl = shouldUseSsl(dbHost, false) ? { rejectUnauthorized: false } : false;

  console.log(`Connecting to PostgreSQL at ${dbHost}:${dbPort} as user "${dbUser}"...`);

  // Step 1: Connect to default 'postgres' database to check/create target database
  const rootClient = new Client({
    host: dbHost,
    port: dbPort,
    user: dbUser,
    password: dbPassword,
    database: 'postgres',
    ssl,
  });

  try {
    await rootClient.connect();
    console.log('Connected to PostgreSQL server.');

    const checkDbRes = await rootClient.query(
      `SELECT 1 FROM pg_database WHERE datname = $1;`,
      [dbName]
    );

    if (checkDbRes.rowCount === 0) {
      console.log(`Database "${dbName}" does not exist. Creating...`);
      await rootClient.query(`CREATE DATABASE "${dbName}";`);
      console.log(`Database "${dbName}" created successfully.`);
    } else {
      console.log(`Database "${dbName}" already exists.`);
    }
  } catch (err) {
    console.error('Error connecting to PostgreSQL server:');
    console.error(`Message: ${err.code || err.message}`);
    console.error('Please verify DB_HOST, DB_PORT, DB_USER, and DB_PASSWORD in backend/.env');
    process.exit(1);
  } finally {
    await rootClient.end().catch(() => {});
  }

  // Step 2: Connect to target database and apply schema and seed
  const appClient = new Client({
    host: dbHost,
    port: dbPort,
    user: dbUser,
    password: dbPassword,
    database: dbName,
    ssl,
  });

  try {
    await appClient.connect();
    console.log(`Connected to database "${dbName}".`);
    await runMigrations(appClient);
    console.log('====================================================');
    console.log('Database initialization completed successfully!');
    console.log('====================================================');
  } catch (err) {
    console.error('Error executing schema/seed:');
    console.error(`Message: ${err.code || err.message}`);
    process.exit(1);
  } finally {
    await appClient.end().catch(() => {});
  }
}

initializeDatabase();
