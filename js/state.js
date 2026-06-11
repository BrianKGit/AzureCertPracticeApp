// Persistent state: XP, levels, streaks, badges, per-cert SRS + exam history.
// Everything lives in localStorage under one key.

const KEY = 'azquest-state-v1';

// Leitner box intervals in days. Box -1 = unseen, 0 = relearn now.
export const SRS_INTERVALS = [0, 1, 3, 7, 14];
export const SRS_MAX_BOX = SRS_INTERVALS.length - 1;
export const MASTERY_BOX = 3; // box >= 3 counts as "mastered"

const DAY_MS = 86400000;

function freshState() {
  return {
    xp: 0,
    streak: { count: 0, last: null }, // last = 'YYYY-MM-DD' local
    badges: [],                       // earned badge ids
    answered: 0,                      // lifetime questions answered
    activeCert: null,
    certs: {},                        // certId -> { srs: {qid:{box,due}}, exams: [...] }
  };
}

let state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return Object.assign(freshState(), JSON.parse(raw));
  } catch (e) { /* corrupted -> start over */ }
  return freshState();
}

export function save() {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function getState() { return state; }

export function resetAll() {
  state = freshState();
  save();
}

export function certState(certId) {
  if (!state.certs[certId]) state.certs[certId] = { srs: {}, exams: [] };
  return state.certs[certId];
}

export function setActiveCert(certId) {
  state.activeCert = certId;
  save();
}

// ---------- XP & levels ----------
// Triangular curve: total XP to reach level L = 100 * L*(L-1)/2
export function levelForXp(xp) {
  return Math.floor((1 + Math.sqrt(1 + 8 * xp / 100)) / 2);
}
export function xpForLevel(level) {
  return 100 * level * (level - 1) / 2;
}
export function levelProgress() {
  const lvl = levelForXp(state.xp);
  const base = xpForLevel(lvl);
  const next = xpForLevel(lvl + 1);
  return { level: lvl, into: state.xp - base, span: next - base };
}

export function addXp(amount) {
  const before = levelForXp(state.xp);
  state.xp += amount;
  const after = levelForXp(state.xp);
  save();
  return { gained: amount, leveledUp: after > before, level: after };
}

// ---------- streak ----------
function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Call once per answered question / completed exam. Returns {extended} when streak grew.
export function touchStreak() {
  const today = todayStr();
  if (state.streak.last === today) return { extended: false, count: state.streak.count };
  const yesterday = new Date(Date.now() - DAY_MS);
  const yStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
  state.streak.count = (state.streak.last === yStr) ? state.streak.count + 1 : 1;
  state.streak.last = today;
  save();
  return { extended: true, count: state.streak.count };
}

// Streak is "live" if last activity was today or yesterday.
export function liveStreak() {
  const today = todayStr();
  if (state.streak.last === today) return state.streak.count;
  const yesterday = new Date(Date.now() - DAY_MS);
  const yStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
  return state.streak.last === yStr ? state.streak.count : 0;
}

// ---------- SRS ----------
export function recordAnswer(certId, qid, correct) {
  const cs = certState(certId);
  const entry = cs.srs[qid] || { box: -1, due: 0 };
  if (correct) {
    entry.box = Math.min((entry.box < 0 ? 0 : entry.box) + 1, SRS_MAX_BOX);
  } else {
    entry.box = 0;
  }
  entry.due = Date.now() + SRS_INTERVALS[entry.box] * DAY_MS;
  cs.srs[qid] = entry;
  state.answered += 1;
  save();
}

// Build a practice session: overdue reviews first, then unseen, then nearest-due.
export function buildSession(certId, questions, size) {
  const cs = certState(certId);
  const now = Date.now();
  const due = [], unseen = [], rest = [];
  for (const q of questions) {
    const e = cs.srs[q.id];
    if (!e) unseen.push(q);
    else if (e.due <= now) due.push(q);
    else rest.push(q);
  }
  due.sort((a, b) => cs.srs[a.id].due - cs.srs[b.id].due);
  shuffle(unseen);
  rest.sort((a, b) => (cs.srs[a.id].box - cs.srs[b.id].box) || (cs.srs[a.id].due - cs.srs[b.id].due));
  return due.concat(unseen, rest).slice(0, size);
}

export function srsCounts(certId, questions) {
  const cs = certState(certId);
  const now = Date.now();
  let due = 0, unseen = 0, mastered = 0;
  for (const q of questions) {
    const e = cs.srs[q.id];
    if (!e) unseen++;
    else {
      if (e.due <= now) due++;
      if (e.box >= MASTERY_BOX) mastered++;
    }
  }
  return { due, unseen, mastered, total: questions.length };
}

export function recordExam(certId, result) {
  certState(certId).exams.push(result);
  save();
}

// ---------- badges ----------
export const BADGES = [
  { id: 'first-steps', icon: '🐣', name: 'First Steps', desc: 'Answer your first question' },
  { id: 'centurion', icon: '💯', name: 'Centurion', desc: 'Answer 100 questions' },
  { id: 'half-k', icon: '🏛️', name: 'Scholar', desc: 'Answer 500 questions' },
  { id: 'streak-3', icon: '🔥', name: 'Warming Up', desc: '3-day streak' },
  { id: 'streak-7', icon: '🌋', name: 'On Fire', desc: '7-day streak' },
  { id: 'streak-30', icon: '☄️', name: 'Unstoppable', desc: '30-day streak' },
  { id: 'level-5', icon: '⭐', name: 'Rising Star', desc: 'Reach level 5' },
  { id: 'level-10', icon: '🌟', name: 'Luminary', desc: 'Reach level 10' },
  { id: 'first-exam', icon: '📝', name: 'Test Drive', desc: 'Finish a mock exam' },
  { id: 'exam-pass', icon: '🎓', name: 'Certified-ish', desc: 'Pass a mock exam (700+)' },
  { id: 'exam-perfect', icon: '👑', name: 'Flawless', desc: 'Score 100% on a mock exam' },
  { id: 'domain-master', icon: '🧠', name: 'Domain Master', desc: 'Master every question in a domain' },
];

// Evaluate all badge conditions; returns newly earned badge defs.
export function checkBadges(ctx = {}) {
  const earned = new Set(state.badges);
  const fresh = [];
  const tryAward = (id, cond) => {
    if (cond && !earned.has(id)) {
      earned.add(id);
      fresh.push(BADGES.find(b => b.id === id));
    }
  };
  tryAward('first-steps', state.answered >= 1);
  tryAward('centurion', state.answered >= 100);
  tryAward('half-k', state.answered >= 500);
  tryAward('streak-3', state.streak.count >= 3);
  tryAward('streak-7', state.streak.count >= 7);
  tryAward('streak-30', state.streak.count >= 30);
  tryAward('level-5', levelForXp(state.xp) >= 5);
  tryAward('level-10', levelForXp(state.xp) >= 10);
  tryAward('first-exam', !!ctx.examFinished);
  tryAward('exam-pass', !!ctx.examPassed);
  tryAward('exam-perfect', !!ctx.examPerfect);
  tryAward('domain-master', !!ctx.domainMastered);
  if (fresh.length) {
    state.badges = [...earned];
    save();
  }
  return fresh;
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export { shuffle };
