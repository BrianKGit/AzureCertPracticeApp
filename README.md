# AzQuest — Azure Certification Practice

A gamified, installable web app (PWA) for practicing Microsoft Azure certification exams on your phone or computer. No backend, no account — everything runs in the browser and your progress is saved on the device.

## Certifications included

| Exam | Name | Level | Questions |
|------|------|-------|-----------|
| AZ-305 | Azure Solutions Architect Expert | Expert | 38 |
| AI-102 | Azure AI Engineer Associate | Associate | 36 |
| AI-900 | Azure AI Fundamentals | Fundamentals | 32 |
| AZ-500 | Azure Security Engineer Associate | Associate | 36 |
| SC-900 | Security, Compliance & Identity Fundamentals | Fundamentals | 32 |
| AZ-900 | Azure Fundamentals | Fundamentals | 36 |
| AZ-104 | Azure Administrator Associate | Associate | 36 |

Every bank's domains and weightings follow Microsoft's official **"skills measured"** outline for that exam, and mock exams sample questions proportionally to those weights.

## Features

- **🎯 Smart practice (spaced repetition)** — Leitner-box scheduling: questions you miss come back immediately, questions you nail space out over 1 → 3 → 7 → 14 days. Sessions automatically prioritize overdue reviews, then new material.
- **⏱️ Exam simulation** — 30 questions sampled by official domain weights, 45-minute countdown, 1000-point scale with the real 700 pass mark, per-domain score breakdown, and full answer review with explanations.
- **⚡ XP & levels** — +10 XP per correct answer, bonuses for finishing and passing mock exams.
- **🔥 Daily streaks** — practice any amount each day to keep the flame alive.
- **🏅 12 badges** — streak milestones, level milestones, exam passes, perfect scores, domain mastery, and more.
- **📈 Progress dashboard** — per-domain mastery bars (weighted by exam percentage), mock exam history, badge case.
- **📚 Every question has an explanation** — you learn *why*, not just *what*.

## Run it locally

Any static file server works. From this folder:

```powershell
# option 1 (Python)
python -m http.server 5500

# option 2 (Node)
npx serve -l 5500 .
```

Then open <http://localhost:5500>.

> A server is required (rather than double-clicking `index.html`) because the app uses ES modules and a service worker.

## Use it on your phone

The easiest path is free static hosting, then "install" it from the browser:

1. **Host it** — push this folder to a GitHub repository and enable **GitHub Pages** (Settings → Pages → deploy from branch). Any static host (Azure Static Web Apps, Netlify, Cloudflare Pages) works the same.
2. **Open the URL on your phone** and choose **Add to Home Screen** (iOS Safari: Share → Add to Home Screen; Android Chrome: menu → Install app).
3. It launches full-screen like a native app and **works offline** after the first load.

On desktop Chrome/Edge, click the install icon in the address bar for a windowed app.

> Progress is stored per device (localStorage). Phone and computer each keep their own streaks and mastery.

## Project structure

```
index.html              app shell
css/styles.css          mobile-first dark theme
js/app.js               views, quiz engine, exam simulator
js/state.js             XP/levels/streaks/badges + spaced-repetition state
data/catalog.js         cert catalog with official domain weights
data/<exam>.js          question banks (one file per exam)
manifest.webmanifest    PWA manifest
sw.js                   service worker (offline cache)
icons/                  app icons
```

## Adding questions or certifications

- **Add a question**: append an object to the relevant `data/<exam>.js` file:
  ```js
  {
    id: 'az900-099',            // unique within the file
    domain: 1,                  // index into the cert's domains array
    q: 'Question text?',
    options: ['Right answer', 'Wrong', 'Wrong', 'Wrong'],
    answer: [0],                // indices of correct options ([0,1] = multi-select)
    explain: 'Why the answer is right.',
  }
  ```
  Option order is shuffled at display time, so listing the correct answer first is fine.
- **Add a certification**: create `data/<newexam>.js`, then register it in `data/catalog.js` with its official domain names/weights from the exam's Microsoft Learn "skills measured" page, and add the file to the precache list in `sw.js`.

## Disclaimer

Questions are original practice material written to align with Microsoft's published exam objectives. They are not actual exam questions. Always check the current skills outline on Microsoft Learn — Microsoft updates exam objectives periodically.
