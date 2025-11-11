const express = require('express');
const fs = require('fs');
const path = require('path');
const bodyParser = require('body-parser');
const cron = require('node-cron');

const DATA_PATH = path.join(__dirname, 'data', 'availability.json');
const PORT = process.env.PORT || 3000;
const TIMEZONE = process.env.TIMEZONE || 'Europe/Prague';
const PASSWORD = process.env.PASSWORD || 'gutlak'; // default password

const TEAM = {
  name: "gutlak",
  members: [
    { nick: "noopys", role: "sniper" },
    { nick: "smety", role: "lurker" },
    { nick: "fire", role: "rifler" },
    { nick: "ice", role: "rifler" },
    { nick: "hábovec", role: "open frager" }
  ]
};

// helpers: ensure data folder/file exists
function ensureDataFile() {
  const dir = path.dirname(DATA_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(DATA_PATH)) {
    const initial = { weeks: {} };
    fs.writeFileSync(DATA_PATH, JSON.stringify(initial, null, 2));
  }
}
function loadData() {
  ensureDataFile();
  return JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
}
function saveData(data) {
  fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2));
}

// ISO week calculation (returns "YYYY-Www")
function getWeekKey(date = new Date()) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function emptyWeekStructure() {
  const week = {};
  TEAM.members.forEach(m => {
    week[m.nick] = [0,0,0,0,0,0,0];
  });
  return week;
}

function ensureCurrentWeek() {
  const data = loadData();
  const key = getWeekKey();
  if (!data.weeks[key]) {
    data.weeks[key] = {
      weekKey: key,
      createdAt: new Date().toISOString(),
      availability: emptyWeekStructure()
    };
    saveData(data);
  }
  return key;
}

// Simple token helpers (NOT cryptographically secure; fine for small internal use)
function makeTokenForUser(user) {
  return Buffer.from(user, 'utf8').toString('base64');
}
function verifyToken(token) {
  if (!token) return null;
  try {
    const user = Buffer.from(token, 'base64').toString('utf8');
    if (TEAM.members.some(m => m.nick === user)) return user;
  } catch (e) {
    return null;
  }
  return null;
}

// Initialize
ensureDataFile();
ensureCurrentWeek();

const app = express();
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

// API: login
// POST /api/login { user, password }
app.post('/api/login', (req, res) => {
  const { user, password } = req.body || {};
  if (!user || !password) return res.status(400).json({ error: 'Missing user or password' });
  if (password !== PASSWORD) return res.status(401).json({ error: 'Invalid password' });
  if (!TEAM.members.some(m => m.nick === user)) return res.status(400).json({ error: 'Unknown user' });
  const token = makeTokenForUser(user);
  return res.json({ ok: true, user, token });
});

// API: team info
app.get('/api/team', (req, res) => {
  res.json({ team: TEAM });
});

// API: availability for current week
app.get('/api/availability', (req, res) => {
  const data = loadData();
  const key = getWeekKey();
  if (!data.weeks[key]) {
    data.weeks[key] = {
      weekKey: key,
      createdAt: new Date().toISOString(),
      availability: emptyWeekStructure()
    };
    saveData(data);
  }
  res.json({
    weekKey: key,
    availability: data.weeks[key].availability
  });
});

// API: set availability for a user for current week
// body: { user: "noopys", days: [0,1,0,1,0,0,0] }
// Requires Authorization: Bearer <token>
app.post('/api/availability', (req, res) => {
  const auth = req.headers.authorization || req.headers['x-token'] || '';
  const token = auth.startsWith('Bearer ') ? auth.split(' ')[1] : auth;
  const tokenUser = verifyToken(token);
  const { user, days } = req.body || {};

  if (!tokenUser) return res.status(401).json({ error: 'Unauthorized' });
  if (!user || !Array.isArray(days) || days.length !== 7) {
    return res.status(400).json({ error: 'Invalid payload. Expected { user, days[7] }' });
  }
  // Only allow user to update their own availability
  if (tokenUser !== user) return res.status(403).json({ error: 'Can only update your own availability' });

  const data = loadData();
  const key = getWeekKey();
  if (!data.weeks[key]) {
    data.weeks[key] = {
      weekKey: key,
      createdAt: new Date().toISOString(),
      availability: emptyWeekStructure()
    };
  }
  if (!data.weeks[key].availability[user]) {
    return res.status(400).json({ error: 'Unknown user' });
  }
  data.weeks[key].availability[user] = days.map(d => d ? 1 : 0);
  saveData(data);
  res.json({ ok: true, weekKey: key, availability: data.weeks[key].availability });
});

// API: manual reset (for testing). This will create an empty structure for the next week key.
app.post('/api/reset', (req, res) => {
  const data = loadData();
  const nextWeekKey = getWeekKey(new Date(Date.now() + 24*60*60*1000));
  if (!data.weeks[nextWeekKey]) {
    data.weeks[nextWeekKey] = {
      weekKey: nextWeekKey,
      createdAt: new Date().toISOString(),
      availability: emptyWeekStructure()
    };
    saveData(data);
  }
  res.json({ ok: true, nextWeekKey });
});

// Schedule weekly reset: every Sunday at 20:00 (configurable timezone)
cron.schedule('0 20 * * 0', () => {
  try {
    const data = loadData();
    const nextWeekKey = getWeekKey(new Date(Date.now() + 24*60*60*1000));
    if (!data.weeks[nextWeekKey]) {
      data.weeks[nextWeekKey] = {
        weekKey: nextWeekKey,
        createdAt: new Date().toISOString(),
        availability: emptyWeekStructure()
      };
      saveData(data);
      console.log(`[${new Date().toISOString()}] Reset availability for next week: ${nextWeekKey}`);
    } else {
      console.log(`[${new Date().toISOString()}] Week ${nextWeekKey} already exists; no reset needed.`);
    }
  } catch (err) {
    console.error('Scheduled reset failed', err);
  }
}, {
  timezone: TIMEZONE
});

app.listen(PORT, () => {
  console.log(`Gutlak planner running on http://localhost:${PORT} (TIMEZONE=${TIMEZONE})`);
  console.log(`Login password (env PASSWORD) is set. Default is "gutlak"`);
});