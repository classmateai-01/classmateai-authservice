const { Pool } = require('pg');

const isLocal = !process.env.DATABASE_URL?.includes('.neon.tech') &&
                 !process.env.DATABASE_URL?.includes('34.46.96');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: isLocal ? false : { rejectUnauthorized: false },
  // Without this, a firewalled/unreachable DB host can leave a connection
  // attempt hanging far longer than any reasonable startup check should wait
  // (OS-level TCP timeouts run well past a minute) instead of failing fast
  // with a clear error.
  connectionTimeoutMillis: 10000,
});

// Handle pool errors
pool.on('error', (err) => {
  console.error('Unexpected database client error:', err.message);
});

// SQL query to initialize the database tables
const initializeDatabase = async () => {
  const createUserTableQuery = `
    CREATE EXTENSION IF NOT EXISTS "pgcrypto";
    
    CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        full_name VARCHAR(100) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        password_hash TEXT,
        profile_image TEXT,
        role VARCHAR(20) NOT NULL DEFAULT 'user',
        provider VARCHAR(20) NOT NULL DEFAULT 'local',
        provider_id VARCHAR(255),
        is_email_verified BOOLEAN NOT NULL DEFAULT FALSE,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        otp_code VARCHAR(10),
        otp_expires_at TIMESTAMP,
        last_login_at TIMESTAMP,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    -- Ensure missing columns are added if the table already existed
    ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name VARCHAR(100);
    ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR(255) UNIQUE;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_image TEXT;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'user';
    ALTER TABLE users ADD COLUMN IF NOT EXISTS provider VARCHAR(20) NOT NULL DEFAULT 'local';
    ALTER TABLE users ADD COLUMN IF NOT EXISTS provider_id VARCHAR(255);
    ALTER TABLE users ADD COLUMN IF NOT EXISTS is_email_verified BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS otp_code VARCHAR(10);
    ALTER TABLE users ADD COLUMN IF NOT EXISTS otp_expires_at TIMESTAMP;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMP;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;

    -- Make password_hash nullable for Google OAuth users
    ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
  `;
  try {
    await pool.query(createUserTableQuery);
    console.log('Database tables verified/initialized successfully.');
  } catch (error) {
    console.error('Failed to initialize database tables:', error.message);
    throw error;
  }
};

module.exports = {
  query: (text, params) => pool.query(text, params),
  pool,
  initializeDatabase,
};
