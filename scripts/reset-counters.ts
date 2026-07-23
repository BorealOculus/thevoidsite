import 'dotenv/config';
import pkg from 'pg';
const { Pool } = pkg;

async function main() {
  const dbUrl = process.env.EyeOfTheVoid || process.env.DATABASE_URL;
  if (!dbUrl) {
    console.log('No DATABASE_URL configured; skipping counter reset.');
    return;
  }

  const pool = new Pool({ connectionString: dbUrl });
  try {
    const result = await pool.query(
      `UPDATE counter SET questionsleft = 5 WHERE type = 'user' RETURNING username`
    );
    console.log(`Reset questionsleft to 5 for ${result.rowCount} user account(s): ${result.rows.map(r => r.username).join(', ')}`);
  } catch (error) {
    console.error('Failed to reset counters:', error);
  } finally {
    await pool.end();
  }
}

main();
