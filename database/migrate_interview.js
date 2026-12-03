/**
 * Safe Non-Destructive Migration Runner for the Interview Preparation Module.
 * Applies database/migrations/001_interview_module.sql and syncs seed questions
 * from ai-service/app/data/interview_questions_bank.json without deleting existing data.
 */

const path = require('path');
const fs = require('fs');
const backendModules = path.resolve(__dirname, '../backend/node_modules');
const { Client } = require(fs.existsSync(path.join(backendModules, 'pg')) ? path.join(backendModules, 'pg') : 'pg');
const dotenv = require(fs.existsSync(path.join(backendModules, 'dotenv')) ? path.join(backendModules, 'dotenv') : 'dotenv');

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

async function runInterviewMigration() {
  const databaseUrl = process.env.DATABASE_URL;
  const dbHost = process.env.DB_HOST || 'localhost';

  const clientConfig = databaseUrl
    ? {
        connectionString: databaseUrl,
        ssl: shouldUseSsl(databaseUrl, true) ? { rejectUnauthorized: false } : false,
      }
    : {
        host: dbHost,
        port: parseInt(process.env.DB_PORT, 10) || 5432,
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD || '',
        database: process.env.DB_NAME || 'career_guidance',
        ssl: shouldUseSsl(dbHost, false) ? { rejectUnauthorized: false } : false,
      };

  const client = new Client(clientConfig);

  try {
    await client.connect();
    console.log('Connected to PostgreSQL for Interview Module migration.');

    const migrationsDir = path.resolve(__dirname, 'migrations');
    const migrationFiles = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
    for (const file of migrationFiles) {
      const migrationSql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      await client.query(migrationSql);
      console.log(`Applied ${file} successfully.`);
    }

    // Sync curated question bank into interview_questions if present
    const bankPath = path.resolve(__dirname, '../ai-service/app/data/interview_questions_bank.json');
    if (fs.existsSync(bankPath)) {
      const bankData = JSON.parse(fs.readFileSync(bankPath, 'utf8'));
      let insertedCount = 0;
      for (const q of bankData) {
        const res = await client.query(
          `INSERT INTO interview_questions
            (role, prep_track, category, difficulty, company_tag, topic, question_text, expected_answer, key_points, explanation, follow_up_questions, is_ai_generated)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, FALSE)
           ON CONFLICT (role, category, question_text) DO UPDATE SET
             prep_track = EXCLUDED.prep_track,
             difficulty = EXCLUDED.difficulty,
             company_tag = EXCLUDED.company_tag,
             topic = EXCLUDED.topic,
             expected_answer = EXCLUDED.expected_answer,
             key_points = EXCLUDED.key_points,
             explanation = EXCLUDED.explanation,
             follow_up_questions = EXCLUDED.follow_up_questions
           RETURNING id`,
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
        if (res.rowCount > 0) insertedCount++;
      }
      console.log(`Synced ${insertedCount} interview questions into PostgreSQL.`);
    }
  } catch (err) {
    console.error('Interview Migration Error:', err.code || err.message);
    process.exit(1);
  } finally {
    await client.end().catch(() => {});
  }
}

runInterviewMigration();
