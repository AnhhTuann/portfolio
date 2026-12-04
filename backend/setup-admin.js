import bcrypt from 'bcryptjs';
import { pool, initDb } from './db.js';

const username = process.argv[2]?.trim();
const password = process.argv[3];

if (!process.env.DATABASE_URL || !username || username.length > 100 ||
    !password || password.length < 16 || Buffer.byteLength(password) > 72) {
  console.error('Set DATABASE_URL and provide an admin username and password (16 characters minimum, 72 bytes maximum).');
  process.exitCode = 1;
} else {
  try {
    await initDb();
    const hash = await bcrypt.hash(password, 10);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE');
      const result = await client.query(
        `INSERT INTO users (username, password_hash)
         SELECT $1, $2 WHERE NOT EXISTS (SELECT 1 FROM users)`,
        [username, hash]
      );
      await client.query('COMMIT');
      console.log(result.rowCount ? 'Admin account provisioned.' : 'Admin account already exists.');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Admin provisioning failed:', error.code || error.name);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
