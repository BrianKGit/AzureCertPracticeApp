import { CERTS, EXAM, getCert } from '../data/catalog.js';
import * as S from './state.js';

const view = document.getElementById('view');
const PRACTICE_SIZE = 10;
const XP_CORRECT = 10;
const XP_WRONG = 2;          // showing up still teaches you something
const XP_EXAM_FINISH = 25;
const XP_EXAM_PASS = 75;

let currentView = 'home';
let quiz = null;             // active practice/exam session
let timerHandle = null;

// ---------------------------------------------------------------- utilities

function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content;
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.getElementById('toast-container').appendChild(el);
  setTimeout(() => el.remove(), 2900);
}

function updateTopbar() {
  const st = S.getState();
  const lp = S.levelProgress();
  document.querySelector('#stat-streak b').textContent = S.liveStreak();
  document.querySelector('#stat-level b').textContent = lp.level;
  document.querySelector('#stat-xp b').textContent = st.xp;
}

function awardToasts(xpResult, freshBadges, streakResult) {
  if (xpResult && xpResult.leveledUp) toast(`⭐ Level up! You're now level ${xpResult.level}`);
  if (streakResult && streakResult.extended) toast(`🔥 Streak: ${streakResult.count} day${streakResult.count > 1 ? 's' : ''}`);
  for (const b of freshBadges || []) toast(`${b.icon} Badge earned: ${b.name}`);
  updateTopbar();
}

function masteryPct(cert) {
  const c = S.srsCounts(cert.id, cert.questions);
  return c.total ? Math.round(100 * c.mastered / c.total) : 0;
}

function ring(pct, color) {
  const r = 19, circ = 2 * Math.PI * r;
  const off = circ * (1 - pct / 100);
  return `<div class="cert-ring">
    <svg width="46" height="46"><circle cx="23" cy="23" r="${r}" fill="none" stroke="#1e4976" stroke-width="5"/>
    <circle cx="23" cy="23" r="${r}" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round"
      stroke-dasharray="${circ}" stroke-dashoffset="${off}"/></svg>
    <span class="pct">${pct}%</span></div>`;
}

function barClass(pct) {
  return pct >= 75 ? 'good' : pct >= 45 ? 'warn' : pct > 0 ? 'bad' : '';
}

function stopTimer() {
  if (timerHandle) { clearInterval(timerHandle); timerHandle = null; }
}

// Domain-weighted exam sampling (largest-remainder allocation).
function sampleExam(cert, size) {
  const byDomain = cert.domains.map(() => []);
  for (const q of cert.questions) byDomain[q.domain].push(q);
  const totalW = cert.domains.reduce((s, d) => s + d.weight, 0);
  const alloc = cert.domains.map((d, i) => {
    const exact = size * d.weight / totalW;
    return { i, base: Math.floor(exact), frac: exact - Math.floor(exact) };
  });
  let used = alloc.reduce((s, a) => s + a.base, 0);
  alloc.sort((a, b) => b.frac - a.frac);
  for (let k = 0; used < size; k = (k + 1) % alloc.length, used++) alloc[k].base++;
  const picked = [];
  for (const a of alloc) {
    const pool = S.shuffle([...byDomain[a.i]]);
    picked.push(...pool.slice(0, Math.min(a.base, pool.length)));
  }
  // top up if any domain pool ran short
  if (picked.length < size) {
    const have = new Set(picked.map(q => q.id));
    const extra = S.shuffle(cert.questions.filter(q => !have.has(q.id)));
    picked.push(...extra.slice(0, size - picked.length));
  }
  return S.shuffle(picked);
}

// ---------------------------------------------------------------- navigation

document.querySelectorAll('#tabbar .tab').forEach(btn => {
  btn.addEventListener('click', () => {
    if (quiz && !quiz.done && !confirm('Leave this session? Progress on unanswered questions is lost.')) return;
    quiz = null;
    stopTimer();
    switchTo(btn.dataset.view);
  });
});

function switchTo(name) {
  currentView = name;
  document.querySelectorAll('#tabbar .tab').forEach(b =>
    b.classList.toggle('active', b.dataset.view === name));
  render();
}

function render() {
  stopTimer();
  ({ home: renderHome, practice: renderPractice, exam: renderExam, progress: renderProgress }[currentView])();
  updateTopbar();
}

// ---------------------------------------------------------------- home

function renderHome() {
  const st = S.getState();
  const streak = S.liveStreak();
  const lp = S.levelProgress();
  view.innerHTML = '';
  view.appendChild(h(`
    <h1>Welcome back 👋</h1>
    <p class="subtitle">Pick a certification, then practice daily to keep your streak alive.</p>
    <div class="summary-stats">
      <div class="cell"><div class="v">🔥 ${streak}</div><div class="k">day streak</div></div>
      <div class="cell"><div class="v">⭐ ${lp.level}</div><div class="k">level (${lp.into}/${lp.span} XP)</div></div>
      <div class="cell"><div class="v">🏅 ${st.badges.length}</div><div class="k">badges</div></div>
    </div>
    <h2>Certifications</h2>
  `));
  for (const cert of CERTS) {
    const counts = S.srsCounts(cert.id, cert.questions);
    const isActive = st.activeCert === cert.id;
    const card = h(`
      <div class="card clickable cert-card ${isActive ? 'selected' : ''}" data-cert="${cert.id}">
        <div class="cert-badge" style="background:${cert.color}">${esc(cert.code)}</div>
        <div class="cert-info">
          <div class="cert-name">${esc(cert.name)}</div>
          <div class="cert-meta">${esc(cert.level)} · ${counts.total} questions · ${counts.due} due · ${counts.unseen} new</div>
        </div>
        ${ring(masteryPct(cert), cert.color)}
      </div>
    `);
    card.querySelector('.card').addEventListener('click', () => {
      S.setActiveCert(cert.id);
      switchTo('practice');
    });
    view.appendChild(card);
  }
}

// ---------------------------------------------------------------- practice

function renderPractice() {
  const st = S.getState();
  const cert = getCert(st.activeCert);
  view.innerHTML = '';
  if (!cert) {
    view.appendChild(h(`
      <h1>Practice</h1>
      <p class="subtitle">Choose a certification on the Home tab to start practicing.</p>
      <button class="btn block" id="go-home">Choose a certification</button>
    `));
    view.querySelector('#go-home').addEventListener('click', () => switchTo('home'));
    return;
  }
  const counts = S.srsCounts(cert.id, cert.questions);
  view.appendChild(h(`
    <h1>Practice — ${esc(cert.code)}</h1>
    <p class="subtitle">${esc(cert.name)}</p>
    <div class="summary-stats">
      <div class="cell"><div class="v">${counts.due}</div><div class="k">due for review</div></div>
      <div class="cell"><div class="v">${counts.unseen}</div><div class="k">new</div></div>
      <div class="cell"><div class="v">${counts.mastered}/${counts.total}</div><div class="k">mastered</div></div>
    </div>
    <div class="card">
      <b>Smart session — ${PRACTICE_SIZE} questions</b>
      <p class="subtitle" style="margin:6px 0 0">Spaced repetition picks what you most need: overdue reviews first, then new material. Wrong answers come back sooner; right answers space out (1 → 3 → 7 → 14 days).</p>
    </div>
    <button class="btn block" id="start-practice">▶ Start session</button>
    <div class="btn-row">
      <button class="btn secondary" id="switch-cert">Switch certification</button>
    </div>
  `));
  view.querySelector('#start-practice').addEventListener('click', () => startPractice(cert));
  view.querySelector('#switch-cert').addEventListener('click', () => switchTo('home'));
}

function startPractice(cert) {
  const qs = S.buildSession(cert.id, cert.questions, PRACTICE_SIZE);
  if (!qs.length) { toast('No questions available'); return; }
  quiz = {
    mode: 'practice', cert, questions: qs, idx: 0,
    correct: 0, xpEarned: 0, done: false, picks: new Set(), revealed: false,
  };
  renderQuestion();
}

// ---------------------------------------------------------------- exam

function renderExam() {
  const st = S.getState();
  const cert = getCert(st.activeCert);
  view.innerHTML = '';
  if (!cert) {
    view.appendChild(h(`
      <h1>Exam simulation</h1>
      <p class="subtitle">Choose a certification on the Home tab first.</p>
      <button class="btn block" id="go-home">Choose a certification</button>
    `));
    view.querySelector('#go-home').addEventListener('click', () => switchTo('home'));
    return;
  }
  const size = Math.min(EXAM.size, cert.questions.length);
  view.appendChild(h(`
    <h1>Exam simulation — ${esc(cert.code)}</h1>
    <p class="subtitle">${esc(cert.name)}</p>
    <div class="card">
      <b>Just like the real thing</b>
      <p class="subtitle" style="margin:8px 0 0">
        ${size} questions, weighted by Microsoft's official domain percentages · ${EXAM.minutes}-minute timer ·
        scored on a 1000-point scale · ${EXAM.passScore} to pass. No feedback until you finish — review every
        answer with explanations at the end.
      </p>
    </div>
    <button class="btn block" id="start-exam">⏱️ Start mock exam</button>
  `));
  view.querySelector('#start-exam').addEventListener('click', () => startExam(cert, size));
}

function startExam(cert, size) {
  quiz = {
    mode: 'exam', cert, questions: sampleExam(cert, size), idx: 0,
    answers: [], correct: 0, done: false, picks: new Set(), revealed: false,
    endsAt: Date.now() + EXAM.minutes * 60000,
  };
  renderQuestion();
}

function examTick() {
  if (!quiz || quiz.mode !== 'exam' || quiz.done) { stopTimer(); return; }
  const left = Math.max(0, quiz.endsAt - Date.now());
  const el = document.getElementById('quiz-timer');
  if (el) {
    const m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
    el.textContent = `${m}:${String(s).padStart(2, '0')}`;
    el.classList.toggle('danger', left < 5 * 60000);
  }
  if (left <= 0) { toast("⏱️ Time's up!"); finishExam(); }
}

// ---------------------------------------------------------------- quiz UI

function renderQuestion() {
  const q = quiz.questions[quiz.idx];
  const cert = quiz.cert;
  const multi = q.answer.length > 1;
  const isExam = quiz.mode === 'exam';
  quiz.picks = new Set();           // holds ORIGINAL option indices
  quiz.order = S.shuffle([...q.options.keys()]); // displayed order -> original index
  quiz.revealed = false;
  view.innerHTML = '';
  view.appendChild(h(`
    <div class="quiz-top">
      <span class="quiz-count">${quiz.idx + 1} / ${quiz.questions.length}</span>
      <div class="quiz-progress"><div class="fill" style="width:${100 * quiz.idx / quiz.questions.length}%"></div></div>
      ${isExam ? '<span class="quiz-timer" id="quiz-timer">--:--</span>' : ''}
    </div>
    <span class="q-domain">${esc(cert.domains[q.domain].name)}</span>
    <p class="q-text">${esc(q.q)}</p>
    ${multi ? `<p class="q-hint">Select ${q.answer.length} answers.</p>` : ''}
    <div class="options" id="options"></div>
    <div id="explain-slot"></div>
    <div class="btn-row">
      ${isExam ? '<button class="btn secondary" id="skip-btn">Skip</button>' : ''}
      <button class="btn" id="submit-btn" disabled>Submit</button>
    </div>
  `));

  const optBox = view.querySelector('#options');
  quiz.order.forEach((orig) => {
    const btn = document.createElement('button');
    btn.className = `option ${multi ? 'multi' : ''}`;
    btn.innerHTML = `<span class="marker"></span><span>${esc(q.options[orig])}</span>`;
    btn.addEventListener('click', () => {
      if (quiz.revealed) return;
      if (multi) {
        quiz.picks.has(orig) ? quiz.picks.delete(orig) : quiz.picks.add(orig);
      } else {
        quiz.picks = new Set([orig]);
      }
      optBox.querySelectorAll('.option').forEach((o, j) => {
        const oj = quiz.order[j];
        o.classList.toggle('picked', quiz.picks.has(oj));
        o.querySelector('.marker').textContent = quiz.picks.has(oj) ? '✓' : '';
      });
      view.querySelector('#submit-btn').disabled = multi
        ? quiz.picks.size !== q.answer.length
        : quiz.picks.size === 0;
    });
    optBox.appendChild(btn);
  });

  view.querySelector('#submit-btn').addEventListener('click', onSubmitAnswer);
  const skip = view.querySelector('#skip-btn');
  if (skip) skip.addEventListener('click', () => { quiz.answers.push({ q, picked: [], correct: false }); nextOrFinish(); });

  if (isExam) {
    examTick();
    if (!timerHandle) timerHandle = setInterval(examTick, 1000);
  }
}

function onSubmitAnswer() {
  const q = quiz.questions[quiz.idx];
  const picked = [...quiz.picks].sort((a, b) => a - b);
  const correct = picked.length === q.answer.length && picked.every((v, i) => v === [...q.answer].sort((a, b) => a - b)[i]);

  if (quiz.mode === 'exam') {
    quiz.answers.push({ q, picked, correct });
    if (correct) quiz.correct++;
    nextOrFinish();
    return;
  }

  // practice: reveal + SRS + XP
  quiz.revealed = true;
  if (correct) quiz.correct++;
  S.recordAnswer(quiz.cert.id, q.id, correct);
  const xpRes = S.addXp(correct ? XP_CORRECT : XP_WRONG);
  quiz.xpEarned += correct ? XP_CORRECT : XP_WRONG;
  const streakRes = S.touchStreak();
  const fresh = S.checkBadges({ domainMastered: domainFullyMastered(quiz.cert, q.domain) });
  awardToasts(xpRes, fresh, streakRes);

  const optBox = view.querySelector('#options');
  optBox.querySelectorAll('.option').forEach((o, j) => {
    const orig = quiz.order[j];
    o.disabled = true;
    if (q.answer.includes(orig)) { o.classList.add('correct'); o.querySelector('.marker').textContent = '✓'; }
    else if (quiz.picks.has(orig)) { o.classList.add('wrong'); o.querySelector('.marker').textContent = '✗'; }
  });
  view.querySelector('#explain-slot').appendChild(h(`
    <div class="explain ${correct ? 'right' : 'wrong'}">
      <div class="verdict ${correct ? 'right' : 'wrong'}">${correct ? `✓ Correct! +${XP_CORRECT} XP` : `✗ Not quite. +${XP_WRONG} XP — it'll come back soon.`}</div>
      ${esc(q.explain)}
    </div>
  `));
  const btn = view.querySelector('#submit-btn');
  btn.textContent = quiz.idx + 1 < quiz.questions.length ? 'Next →' : 'Finish';
  btn.disabled = false;
  btn.replaceWith(btn.cloneNode(true));
  view.querySelector('#submit-btn').addEventListener('click', nextOrFinish);
}

function domainFullyMastered(cert, domainIdx) {
  const cs = S.certState(cert.id);
  const qs = cert.questions.filter(q => q.domain === domainIdx);
  return qs.length > 0 && qs.every(q => (cs.srs[q.id]?.box ?? -1) >= S.MASTERY_BOX);
}

function nextOrFinish() {
  quiz.idx++;
  if (quiz.idx < quiz.questions.length) { renderQuestion(); return; }
  quiz.mode === 'exam' ? finishExam() : finishPractice();
}

// ---------------------------------------------------------------- summaries

function finishPractice() {
  quiz.done = true;
  const pct = Math.round(100 * quiz.correct / quiz.questions.length);
  view.innerHTML = '';
  view.appendChild(h(`
    <h1>Session complete 🎉</h1>
    <div class="big-score"><div class="num ${pct >= 70 ? 'pass' : 'fail'}">${pct}%</div>
    <div class="label">${quiz.correct} of ${quiz.questions.length} correct · +${quiz.xpEarned} XP</div></div>
    <div class="btn-row">
      <button class="btn secondary" id="to-progress">View progress</button>
      <button class="btn" id="again">Practice again</button>
    </div>
  `));
  view.querySelector('#again').addEventListener('click', () => { quiz = null; renderPractice(); });
  view.querySelector('#to-progress').addEventListener('click', () => { quiz = null; switchTo('progress'); });
}

function finishExam() {
  stopTimer();
  quiz.done = true;
  // questions never reached (timer expiry) count as unanswered
  while (quiz.answers.length < quiz.questions.length) {
    quiz.answers.push({ q: quiz.questions[quiz.answers.length], picked: [], correct: false });
  }
  const total = quiz.questions.length;
  const score = Math.round(1000 * quiz.correct / total);
  const passed = score >= EXAM.passScore;
  const perfect = quiz.correct === total;

  // exam answers also feed the SRS so weak spots resurface in practice
  for (const a of quiz.answers) S.recordAnswer(quiz.cert.id, a.q.id, a.correct);
  S.recordExam(quiz.cert.id, { date: Date.now(), score, correct: quiz.correct, total });
  const xpRes = S.addXp(XP_EXAM_FINISH + (passed ? XP_EXAM_PASS : 0));
  const streakRes = S.touchStreak();
  const fresh = S.checkBadges({ examFinished: true, examPassed: passed, examPerfect: perfect });
  awardToasts(xpRes, fresh, streakRes);

  // per-domain breakdown
  const dom = quiz.cert.domains.map(() => ({ right: 0, total: 0 }));
  for (const a of quiz.answers) { dom[a.q.domain].total++; if (a.correct) dom[a.q.domain].right++; }

  view.innerHTML = '';
  view.appendChild(h(`
    <h1>Exam results — ${esc(quiz.cert.code)}</h1>
    <div class="big-score"><div class="num ${passed ? 'pass' : 'fail'}">${score}</div>
    <div class="label">out of 1000 · ${quiz.correct}/${total} correct · pass mark ${EXAM.passScore}</div></div>
    <div class="verdict-banner ${passed ? 'pass' : 'fail'}">${passed ? '🎓 PASS — great work!' : '📚 Not yet — keep practicing!'}</div>
    <h2>Domain breakdown</h2>
    <div class="card" id="domain-bars"></div>
    <h2>Answer review</h2>
    <div id="review-list"></div>
    <div class="btn-row">
      <button class="btn secondary" id="to-progress">View progress</button>
      <button class="btn" id="retake">Retake exam</button>
    </div>
  `));

  const bars = view.querySelector('#domain-bars');
  quiz.cert.domains.forEach((d, i) => {
    const t = dom[i];
    const pct = t.total ? Math.round(100 * t.right / t.total) : 0;
    bars.appendChild(h(`
      <div class="bar-row">
        <div class="bar-label"><span>${esc(d.name)}</span><span class="val">${t.right}/${t.total}</span></div>
        <div class="bar"><div class="fill ${barClass(pct)}" style="width:${pct}%"></div></div>
      </div>
    `));
  });

  const reviewBox = view.querySelector('#review-list');
  quiz.answers.forEach((a, n) => {
    const card = h(`
      <div class="card">
        <div class="bar-label"><b>Q${n + 1} ${a.correct ? '✅' : '❌'}</b>
        <span class="val">${esc(quiz.cert.domains[a.q.domain].name)}</span></div>
        <p class="q-text" style="font-size:.93rem">${esc(a.q.q)}</p>
        <div class="explain ${a.correct ? 'right' : 'wrong'}" style="margin-top:8px">
          <b>Correct:</b> ${a.q.answer.map(i => esc(a.q.options[i])).join(' · ')}<br/>
          ${a.picked.length && !a.correct ? `<b>You picked:</b> ${a.picked.map(i => esc(a.q.options[i])).join(' · ')}<br/>` : ''}
          ${!a.picked.length ? '<b>You picked:</b> (skipped)<br/>' : ''}
          ${esc(a.q.explain)}
        </div>
      </div>
    `);
    reviewBox.appendChild(card);
  });

  view.querySelector('#retake').addEventListener('click', () => { quiz = null; renderExam(); });
  view.querySelector('#to-progress').addEventListener('click', () => { quiz = null; switchTo('progress'); });
}

// ---------------------------------------------------------------- progress

function renderProgress() {
  const st = S.getState();
  const lp = S.levelProgress();
  const cert = getCert(st.activeCert);
  view.innerHTML = '';
  view.appendChild(h(`
    <h1>Your progress</h1>
    <div class="summary-stats">
      <div class="cell"><div class="v">⚡ ${st.xp}</div><div class="k">total XP</div></div>
      <div class="cell"><div class="v">🔥 ${S.liveStreak()}</div><div class="k">day streak</div></div>
      <div class="cell"><div class="v">📊 ${st.answered}</div><div class="k">answered</div></div>
    </div>
    <div class="card">
      <div class="bar-label"><span>⭐ Level ${lp.level}</span><span class="val">${lp.into} / ${lp.span} XP to level ${lp.level + 1}</span></div>
      <div class="bar"><div class="fill" style="width:${Math.round(100 * lp.into / lp.span)}%"></div></div>
    </div>
  `));

  if (cert) {
    const counts = S.srsCounts(cert.id, cert.questions);
    view.appendChild(h(`<h2>${esc(cert.code)} mastery — ${masteryPct(cert)}%</h2>`));
    const card = h('<div class="card" id="dom-mastery"></div>');
    view.appendChild(card);
    const box = view.querySelector('#dom-mastery');
    const cs = S.certState(cert.id);
    cert.domains.forEach((d, i) => {
      const qs = cert.questions.filter(q => q.domain === i);
      const mastered = qs.filter(q => (cs.srs[q.id]?.box ?? -1) >= S.MASTERY_BOX).length;
      const pct = qs.length ? Math.round(100 * mastered / qs.length) : 0;
      box.appendChild(h(`
        <div class="bar-row">
          <div class="bar-label"><span>${esc(d.name)} <span class="val">(${d.weight}% of exam)</span></span><span class="val">${mastered}/${qs.length}</span></div>
          <div class="bar"><div class="fill ${barClass(pct)}" style="width:${pct}%"></div></div>
        </div>
      `));
    });

    const exams = S.certState(cert.id).exams.slice(-8).reverse();
    view.appendChild(h('<h2>Mock exam history</h2>'));
    const hist = h('<div class="card" id="exam-hist"></div>');
    view.appendChild(hist);
    const hb = view.querySelector('#exam-hist');
    if (!exams.length) {
      hb.appendChild(h('<p class="empty-note">No mock exams yet — try the Exam tab.</p>'));
    } else {
      for (const e of exams) {
        const d = new Date(e.date);
        hb.appendChild(h(`
          <div class="history-item">
            <span>${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            <span>${e.correct}/${e.total}</span>
            <span class="history-score ${e.score >= EXAM.passScore ? 'pass' : 'fail'}">${e.score}</span>
          </div>
        `));
      }
    }
  } else {
    view.appendChild(h('<p class="empty-note">Select a certification on Home to see per-domain mastery.</p>'));
  }

  view.appendChild(h('<h2>Badges</h2>'));
  const grid = h('<div class="badge-grid" id="badge-grid"></div>');
  view.appendChild(grid);
  const gb = view.querySelector('#badge-grid');
  for (const b of S.BADGES) {
    const got = st.badges.includes(b.id);
    gb.appendChild(h(`
      <div class="badge-tile ${got ? '' : 'locked'}" title="${esc(b.desc)}">
        <div class="icon">${b.icon}</div><div class="name">${esc(b.name)}</div>
      </div>
    `));
  }

  view.appendChild(h(`
    <div class="btn-row"><button class="btn secondary" id="reset-all">Reset all progress</button></div>
  `));
  view.querySelector('#reset-all').addEventListener('click', () => {
    if (confirm('Really erase ALL progress, XP, streaks, and badges?')) {
      S.resetAll();
      render();
      toast('Progress reset');
    }
  });
}

// ---------------------------------------------------------------- boot

render();
