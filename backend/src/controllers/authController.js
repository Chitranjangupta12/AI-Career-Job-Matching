const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const env = require('../config/env');
const { successResponse, errorResponse } = require('../utils/responseHelper');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DB_CONNECTION_ERROR_CODES = new Set([
  'ENOTFOUND',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'ECONNRESET',
  'EHOSTUNREACH',
  '28P01',
  '28000',
  '3D000',
  '57P03',
]);

const generateToken = (user) => {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
};

const handleAuthDbError = (res, error, fallbackMessage) => {
  const errCode = error?.code;
  const errMsg = error?.message || '';
  // Log only non-sensitive error code/message
  console.error('Auth Error:', errCode || errMsg || 'Unknown error');

  if (errCode === '23505') {
    return errorResponse(res, 'An account with this email already exists.', 409);
  }
  if (errCode === '23502' || errCode === '23514' || errCode === '22001') {
    return errorResponse(res, 'Invalid input data provided.', 400);
  }
  if (errCode === '42P01') {
    return errorResponse(res, 'Database schema is not initialized. Please run database setup.', 503);
  }
  if (
    DB_CONNECTION_ERROR_CODES.has(errCode) ||
    /connection terminated|timeout|econnrefused|enotfound|does not support ssl/i.test(errMsg)
  ) {
    return errorResponse(res, 'Database service is temporarily unavailable. Please try again later.', 503);
  }

  return errorResponse(res, fallbackMessage, 500);
};

// Register
exports.register = async (req, res) => {
  let client;
  try {
    const { name, email, password, role, company_name } = req.body || {};

    if (
      typeof name !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      typeof role !== 'string'
    ) {
      return errorResponse(res, 'Name, email, password, and role are required.', 400);
    }

    const trimmedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedRole = role.trim().toLowerCase();

    if (trimmedName.length < 2 || trimmedName.length > 255) {
      return errorResponse(res, 'Full name must be between 2 and 255 characters.', 400);
    }

    if (!EMAIL_REGEX.test(normalizedEmail) || normalizedEmail.length > 255) {
      return errorResponse(res, 'Please provide a valid email address.', 400);
    }

    if (password.length < 6 || password.length > 128) {
      return errorResponse(res, 'Password must be between 6 and 128 characters.', 400);
    }

    const validRoles = ['student', 'recruiter'];
    if (!validRoles.includes(normalizedRole)) {
      return errorResponse(res, 'Invalid role. Must be student or recruiter.', 400);
    }

    let companyName = null;
    if (normalizedRole === 'recruiter') {
      const providedCompany = typeof company_name === 'string' ? company_name.trim() : '';
      companyName = (providedCompany || `${trimmedName}'s Organization`).slice(0, 255);
      if (companyName.length < 2) {
        return errorResponse(res, 'Company name must be at least 2 characters.', 400);
      }
    }

    client = await db.getClient();
    await client.query('BEGIN');

    // Check if user already exists (case-insensitive)
    const existingUser = await client.query(
      'SELECT id FROM users WHERE LOWER(email) = $1',
      [normalizedEmail]
    );
    if (existingUser.rows.length > 0) {
      await client.query('ROLLBACK');
      return errorResponse(res, 'An account with this email already exists.', 409);
    }

    // Hash password with bcrypt
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // Insert user
    const newUserRes = await client.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, role, created_at`,
      [trimmedName, normalizedEmail, passwordHash, normalizedRole]
    );

    const user = newUserRes.rows[0];

    // Create corresponding role-specific profile
    if (user.role === 'student') {
      const studentProfileRes = await client.query(
        `INSERT INTO student_profiles (user_id, headline)
         VALUES ($1, $2)
         RETURNING id`,
        [user.id, 'Computer Science Student']
      );
      user.studentProfileId = studentProfileRes.rows[0].id;
    } else if (user.role === 'recruiter') {
      const recruiterProfileRes = await client.query(
        `INSERT INTO recruiter_profiles (user_id, company_name)
         VALUES ($1, $2)
         RETURNING id, company_name`,
        [user.id, companyName]
      );
      user.recruiterProfileId = recruiterProfileRes.rows[0].id;
      user.companyName = recruiterProfileRes.rows[0].company_name;
    }

    await client.query('COMMIT');

    const token = generateToken(user);

    return successResponse(
      res,
      {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          ...(user.studentProfileId && { studentProfileId: user.studentProfileId }),
          ...(user.recruiterProfileId && {
            recruiterProfileId: user.recruiterProfileId,
            companyName: user.companyName,
          }),
        },
        token,
      },
      'Registration successful!',
      201
    );
  } catch (error) {
    if (client) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackErr) {
        console.error('Rollback Error:', rollbackErr.message);
      }
    }
    return handleAuthDbError(res, error, 'Internal server error during registration.');
  } finally {
    if (client) {
      client.release();
    }
  }
};

// Login
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return errorResponse(res, 'Email and password are required.', 400);
    }

    const normalizedEmail = email.trim().toLowerCase();

    const userRes = await db.query(
      `SELECT id, name, email, password_hash, role, is_active FROM users WHERE LOWER(email) = $1`,
      [normalizedEmail]
    );

    if (userRes.rows.length === 0) {
      return errorResponse(res, 'Invalid email or password.', 401);
    }

    const user = userRes.rows[0];

    if (!user.is_active) {
      return errorResponse(res, 'Your account has been deactivated. Please contact support.', 403);
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return errorResponse(res, 'Invalid email or password.', 401);
    }

    // Attach profile ID
    let profileData = {};
    if (user.role === 'student') {
      const pRes = await db.query('SELECT id, headline FROM student_profiles WHERE user_id = $1', [user.id]);
      if (pRes.rows.length > 0) {
        user.studentProfileId = pRes.rows[0].id;
        profileData.headline = pRes.rows[0].headline;
      }
    } else if (user.role === 'recruiter') {
      const pRes = await db.query('SELECT id, company_name FROM recruiter_profiles WHERE user_id = $1', [user.id]);
      if (pRes.rows.length > 0) {
        user.recruiterProfileId = pRes.rows[0].id;
        user.companyName = pRes.rows[0].company_name;
        profileData.company_name = pRes.rows[0].company_name;
      }
    }

    const token = generateToken(user);

    return successResponse(
      res,
      {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          studentProfileId: user.studentProfileId,
          recruiterProfileId: user.recruiterProfileId,
          companyName: user.companyName,
          ...profileData,
        },
        token,
      },
      'Login successful!'
    );
  } catch (error) {
    return handleAuthDbError(res, error, 'Internal server error during login.');
  }
};

// Get current user details
exports.getMe = async (req, res) => {
  try {
    const userId = req.user.id;
    const userRes = await db.query(
      `SELECT id, name, email, role, is_active, created_at FROM users WHERE id = $1`,
      [userId]
    );

    if (userRes.rows.length === 0) {
      return errorResponse(res, 'User not found.', 404);
    }

    const user = userRes.rows[0];

    if (user.role === 'student') {
      const pRes = await db.query('SELECT * FROM student_profiles WHERE user_id = $1', [userId]);
      user.profile = pRes.rows[0] || null;
    } else if (user.role === 'recruiter') {
      const pRes = await db.query('SELECT * FROM recruiter_profiles WHERE user_id = $1', [userId]);
      user.profile = pRes.rows[0] || null;
    }

    return successResponse(res, { user }, 'User details fetched successfully.');
  } catch (error) {
    return handleAuthDbError(res, error, 'Failed to fetch user profile.');
  }
};

// Admin Login (Secure Backend-Only Comparison)
exports.adminLogin = async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
      return errorResponse(res, 'Invalid email or password.', 401);
    }

    const normalizedEmail = email.trim().toLowerCase();
    const configAdminEmail = (env.ADMIN_EMAIL || '').trim().toLowerCase();
    const configAdminPassword = env.ADMIN_PASSWORD || '';

    if (!configAdminEmail || !configAdminPassword) {
      return errorResponse(res, 'Administrator authentication is not configured.', 503);
    }

    // Verify credentials strictly against backend environment configuration
    const isEmailMatch = normalizedEmail === configAdminEmail;
    const isPasswordMatch = password === configAdminPassword;

    if (!isEmailMatch || !isPasswordMatch) {
      return errorResponse(res, 'Invalid email or password.', 401);
    }

    // Ensure administrator user record exists in the database for consistency
    const adminUserRes = await db.query(
      `SELECT id, name, email, role, is_active FROM users WHERE LOWER(email) = $1`,
      [configAdminEmail]
    );

    let adminUser;
    if (adminUserRes.rows.length === 0) {
      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(configAdminPassword, salt);
      const insertRes = await db.query(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ($1, $2, $3, 'admin')
         RETURNING id, name, email, role, is_active`,
        ['System Administrator', configAdminEmail, passwordHash]
      );
      adminUser = insertRes.rows[0];
    } else {
      adminUser = adminUserRes.rows[0];
      if (adminUser.role !== 'admin' || !adminUser.is_active) {
        await db.query(`UPDATE users SET role = 'admin', is_active = TRUE WHERE id = $1`, [adminUser.id]);
        adminUser.role = 'admin';
        adminUser.is_active = true;
      }
    }

    const token = generateToken(adminUser);

    return successResponse(
      res,
      {
        user: {
          id: adminUser.id,
          name: adminUser.name || 'System Administrator',
          email: adminUser.email,
          role: 'admin',
        },
        token,
      },
      'Admin authentication successful!'
    );
  } catch (error) {
    return handleAuthDbError(res, error, 'Internal server error during authentication.');
  }
};
