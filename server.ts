import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import pkg from 'pg';
const { Pool } = pkg;

// Combined score (word_similarity * similarity, 0-1) a query must clear to
// count as a match. word_similarity alone rewards a keyword merely being
// contained in the query, which lets a short keyword (e.g. "Exit") win
// against a longer, more specific question it's a substring of (e.g. "Find
// Exit") whenever the longer one has a typo. Multiplying by full-string
// similarity requires the winning candidate to also be proportionally the
// right shape, so a short substring can't out-rank a real longer match.
// Stress-tested against the `main` table: true matches score >= 0.18,
// unrelated queries top out around 0.05.
const SIMILARITY_THRESHOLD = 0.15;

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Database Connection
  const dbUrl = process.env.EyeOfTheVoid || process.env.DATABASE_URL;
  let pool: pkg.Pool | null = null;
  if (dbUrl) {
    pool = new Pool({
      connectionString: dbUrl,
      ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined
    });
    console.log("PostgreSQL Pool initialized.");

    // Powers the fuzzy question matching in /api/search below.
    await pool.query('CREATE EXTENSION IF NOT EXISTS pg_trgm');
  }

  // Login API Endpoint
  app.post('/api/login', async (req, res) => {
    const { username } = req.body;
    const name = typeof username === 'string' ? username.trim() : '';

    if (!name) {
      return res.status(400).json({ error: 'A name is required to enter the archives.' });
    }

    if (!pool) {
      // Mock response for preview/design when DB isn't connected yet
      return res.json({ username: name, realname: name, questionsleft: 5 });
    }

    try {
      const result = await pool.query('SELECT questionsleft, realname FROM counter WHERE username = $1', [name]);
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'The archives do not recognize that name.' });
      }
      res.json({ username: name, realname: result.rows[0].realname, questionsleft: result.rows[0].questionsleft });
    } catch (error) {
      console.error("DB Error:", error);
      res.status(500).json({ error: 'Internal Server Error while verifying your identity.' });
    }
  });

  // Counter API Endpoint
  app.get('/api/counter', async (req, res) => {
    const username = typeof req.query.username === 'string' ? req.query.username.trim() : '';
    if (!username) {
      return res.status(400).json({ error: 'A name is required.' });
    }

    if (!pool) {
      // Mock response for preview/design when DB isn't connected yet
      return res.json({ questionsleft: 5, realname: username });
    }
    try {
      const result = await pool.query('SELECT questionsleft, realname FROM counter WHERE username = $1', [username]);
      if (result.rows.length > 0) {
        res.json({ questionsleft: result.rows[0].questionsleft, realname: result.rows[0].realname });
      } else {
        res.status(404).json({ error: 'The archives do not recognize that name.' });
      }
    } catch (error) {
      console.error("DB Error:", error);
      res.status(500).json({ error: 'Failed to fetch counter' });
    }
  });

  // Search API Endpoint
  app.post('/api/search', async (req, res) => {
    const { query, username } = req.body;
    const name = typeof username === 'string' ? username.trim() : '';

    if (!name) {
      return res.status(400).json({ error: 'You must state your name before consulting the archives.' });
    }

    if (!pool) {
      // Mock response for preview/design when DB isn't connected yet
      return res.json({
        answer: `[SYSTEM: Database disconnected]\nThe archives whisper in the dark... You asked about "${query}". The old tomes reveal nothing but shadows and ash.\n\n(Configure DATABASE_URL to connect your real PostgreSQL server).`
      });
    }

    try {
      // Check counter first
      const counterRes = await pool.query('SELECT questionsleft FROM counter WHERE username = $1', [name]);
      if (counterRes.rows.length === 0) {
        return res.status(404).json({ error: 'The archives do not recognize that name.' });
      }
      const left = counterRes.rows[0]?.questionsleft || 0;

      if (left <= 0) {
        return res.status(403).json({ error: 'Your essence is depleted. No more questions allowed.', questionsleft: 0 });
      }

      // Decrement counter
      await pool.query('UPDATE counter SET questionsleft = questionsleft - 1 WHERE username = $1', [name]);

      // The `main` table has many overlapping questions (e.g. "Defeat" /
      // "How to defeat" / "How to defeat you" each with different answers),
      // and visitors phrase their question every which way ("who is fesor?",
      // typos...). word_similarity handles the extra chatter; multiplying by
      // similarity stops a short question from out-scoring a longer, more
      // specific one it's merely a substring of. See SIMILARITY_THRESHOLD.
      const result = await pool.query(
        `SELECT answer,
                word_similarity(lower(question), lower($1)) * similarity(lower(question), lower($1)) AS score
         FROM main
         ORDER BY score DESC
         LIMIT 1`,
        [query]
      );

      const topMatch = result.rows[0];
      const answer = topMatch && topMatch.score >= SIMILARITY_THRESHOLD
        ? topMatch.answer
        : "No answer found in the dark archives.";
      
      res.json({ answer, questionsleft: left - 1 });
    } catch (error) {
      console.error("Database query failed:", error);
      res.status(500).json({ error: 'Internal Server Error while consulting the archives.' });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
