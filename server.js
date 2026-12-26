import express from 'express';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';

const PORT = process.env.PORT || 3000;
const TOKEN = process.env.GITHUB_TOKEN;
const HOURS = Number(process.env.CHECK_HOURS) || 6;

mkdirSync('data', { recursive: true });
const db = new DatabaseSync('data/tracker.db');
db.exec(`CREATE TABLE IF NOT EXISTS apps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  repo TEXT NOT NULL,
  installed TEXT NOT NULL,
  latest TEXT,
  release_url TEXT,
  published_at TEXT,
  checked_at TEXT,
  etag TEXT,
  error TEXT
)`);

const getApp = db.prepare('SELECT * FROM apps WHERE id = ?');
const allApps = db.prepare('SELECT * FROM apps ORDER BY name COLLATE NOCASE');

// "v1.2.3" -> { nums: [1,2,3], pre: '' }
function parse(tag) {
  const m = String(tag).match(/(\d+(?:\.\d+)*)(?:-([0-9A-Za-z.-]+))?/);
  return m ? { nums: m[1].split('.').map(Number), pre: m[2] || '' } : null;
}

function isNewer(latest, installed) {
  const a = parse(latest), b = parse(installed);
  if (!a || !b) return latest !== installed;
  for (let i = 0; i < Math.max(a.nums.length, b.nums.length); i++) {
    const diff = (a.nums[i] || 0) - (b.nums[i] || 0);
    if (diff) return diff > 0;
  }
  if (a.pre === b.pre) return false;
  if (!a.pre || !b.pre) return !a.pre; // 2.0.0 jest nowsze niż 2.0.0-rc1
  return a.pre.localeCompare(b.pre, undefined, { numeric: true }) > 0;
}

// "owner/repo" lub pełny link do GitHuba
function parseRepo(input) {
  const s = String(input).trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '');
  const m = s.match(/^([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[\/?#].*)?$/);
  return m ? `${m[1]}/${m[2]}` : null;
}

async function check(app) {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'version-tracker' };
  if (TOKEN) headers.Authorization = `Bearer ${TOKEN}`;
  if (app.etag) headers['If-None-Match'] = app.etag;
  const now = new Date().toISOString();
  try {
    const res = await fetch(`https://api.github.com/repos/${app.repo}/releases/latest`,
      { headers, signal: AbortSignal.timeout(10000) });
    if (res.status === 304) {
      db.prepare('UPDATE apps SET checked_at = ?, error = NULL WHERE id = ?').run(now, app.id);
    } else if (res.ok) {
      const r = await res.json();
      db.prepare(`UPDATE apps SET latest = ?, release_url = ?, published_at = ?,
        etag = ?, checked_at = ?, error = NULL WHERE id = ?`)
        .run(r.tag_name, r.html_url, r.published_at, res.headers.get('etag'), now, app.id);
    } else {
      throw new Error(res.status === 404 ? 'Nie znaleziono repo lub brak releasów'
        : [403, 429].includes(res.status) ? 'Limit GitHub API lub brak dostępu'
        : `Błąd GitHub: ${res.status}`);
    }
  } catch (e) {
    db.prepare('UPDATE apps SET error = ?, checked_at = ? WHERE id = ?').run(e.message, now, app.id);
  }
}

let running = false;
async function checkAll() {
  if (running) return;
  running = true;
  try {
    for (const app of allApps.all()) await check(app);
  } finally {
    running = false;
  }
}

const view = a => ({ ...a, updateAvailable: !!a.latest && isNewer(a.latest, a.installed) });
const text = v => (typeof v === 'string' ? v.trim().slice(0, 100) : '');

const server = express();
server.use(express.json());
server.use(express.static('public'));

server.get('/api/apps', (req, res) => res.json(allApps.all().map(view)));

server.post('/api/apps', async (req, res) => {
  const name = text(req.body?.name), installed = text(req.body?.installed);
  const repo = parseRepo(req.body?.repo ?? '');
  if (!name || !installed || !repo)
    return res.status(400).json({ error: 'Podaj nazwę, repo (owner/repo) i wersję.' });
  const { lastInsertRowid } = db.prepare('INSERT INTO apps (name, repo, installed) VALUES (?, ?, ?)')
    .run(name, repo, installed);
  await check(getApp.get(lastInsertRowid));
  res.status(201).json(view(getApp.get(lastInsertRowid)));
});

server.patch('/api/apps/:id', (req, res) => {
  const installed = text(req.body?.installed);
  if (!installed) return res.status(400).json({ error: 'Podaj wersję.' });
  db.prepare('UPDATE apps SET installed = ? WHERE id = ?').run(installed, req.params.id);
  res.sendStatus(204);
});

server.delete('/api/apps/:id', (req, res) => {
  db.prepare('DELETE FROM apps WHERE id = ?').run(req.params.id);
  res.sendStatus(204);
});

server.post('/api/check', async (req, res) => {
  await checkAll();
  res.sendStatus(204);
});

server.listen(PORT, () => console.log(`http://localhost:${PORT}`));
checkAll();
setInterval(checkAll, HOURS * 3600 * 1000);
