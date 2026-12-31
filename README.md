# BandQuest — IELTS Mastery

An offline-first, Duolingo-style IELTS Academic preparation web application covering all four IELTS test modules (**Listening, Reading, Writing, and Speaking**), timed mock exams, interactive speaking practice, projected Band score analytics, and gamified daily habits.

---

## Features

- **Structured 4-Skill Learning Path**
  - 4 progressive IELTS units (12 bite-sized lessons) covering Listening distractors & signposting, Academic Reading True/False/Not Given & paragraph headings, Writing Task 1 overviews & Task 2 thesis drills, and Speaking Parts 1–3.
  - 6 interactive exercise formats: Listening audio MCQ, True/False/Not Given, Multiple Choice, Word-Bank Sentence Builder, Matching Pairs, and Writing Micro-Drills with instant rubric feedback.
- **Timed Mock Exams**
  - Full-length and section-focused timed mock simulations across Listening, Reading, Writing, and Speaking with countdown timers, question navigation, and official IELTS 0.5-band scoring.
- **Interactive Speaking Studio**
  - Realistic IELTS Part 1, Part 2 (60-second prep timer + cue-card scratchpad), and Part 3 prompts.
  - Spoken Examiner playback via the browser's Speech Synthesis API, live microphone dictation via Web Speech Recognition (with direct text fallback), instant offline scoring across Fluency & Coherence, Lexical Resource, Grammatical Range, and Pronunciation/Delivery, plus Band 8.5 model answers.
- **Projected Band Score & Diagnostic Analytics**
  - Weighted projected overall Band score (official IELTS 0.5 rounding) compared against a customizable target Band (6.5–8.5).
  - 4-skill balance radar chart, recent Band trajectory, verified strengths, priority weaknesses ranked by sub-skill accuracy, and direct one-click drill links to fix weak spots.
- **Gamified Daily Streaks, XP Ranks & Achievement Badges**
  - Daily XP quests, consecutive-day streak tracker with automatic Streak Freeze protection, Scholar Rank progression levels, and 8 unlockable IELTS achievement badges with live unlock notifications.

---

## Offline-First & Zero-Storage-Cost Architecture

BandQuest is engineered so public visitors can study completely offline without incurring server or database storage bills:

- **100% Local Persistence by Default:** All lesson mastery, streaks, XP, badges, mock exam history, and speaking logs are stored in the browser's `localStorage`.
- **Portable JSON Backup:** Learners can export and import a single `.json` backup file at any time to transfer progress across devices.
- **Offline Audio & Scoring:** Listening passages, Examiner voice playback, and Speaking/Writing rubric evaluators run locally in the browser with no external requests required.
- **Strictly Optional Online Enhancements:**
  - *AI Examiner & Study Coach:* Opt-in server-side `/api/ielts/*` endpoints provide deeper feedback when online and when `GEMINI_API_KEY` is configured.
  - *Manual Cloud Sync:* Optional Google sign-in syncs a single compact (`< 2 KB`) progress summary document to Firestore only when explicitly triggered by the user. Zero writes occur for guest users.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Vite 8
- **Backend (Optional AI Proxy):** Express, Node.js, `@google/genai`
- **Optional Cloud Backup:** Firebase Authentication & Cloud Firestore (hardened via `firestore.rules`)
- **Testing:** Node built-in test runner (`node:test`) with `tsx`

---

## Getting Started

### Prerequisites

- Node.js 20+
- npm

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables (Optional)

Copy `.env.example` to `.env` if you want to enable optional online AI coaching routes:

```bash
cp .env.example .env
```

```env
GEMINI_API_KEY="your_api_key_here"
APP_URL="http://localhost:3000"
```

> All core learning, mock exam, speaking practice, streak, XP, and analytics features work without setting an API key.

### 3. Run Locally

```bash
npm run dev
```

Open `http://localhost:3000` in your browser.

### 4. Type-Check, Test & Build

```bash
# Type-check with TypeScript
npm run lint

# Run unit tests (IELTS band rounding, streaks, achievements, Firestore rules)
npx tsx --test src/utils/ieltsScoring.test.ts src/utils/achievements.test.ts firestore.rules.test.ts

# Build production bundle
npm run build

# Start production server
npm start
```

---

## Project Structure

```text
├── server.ts                         # Express + Vite server & optional stateless AI endpoints
├── firestore.rules                   # Strict per-user Firestore security rules
├── firebase-blueprint.json           # Firestore schema definition
├── src/
│   ├── App.tsx                       # Root layout, navigation, state & badge unlock toasts
│   ├── components/                   # LearningPath, LessonPlayer, MockTests, SpeakingStudio, Analytics, CompanionRail, BackupSyncModal
│   ├── data/                         # Offline IELTS curriculum, mock exams & speaking prompts
│   ├── services/                     # localStorageService, speechAudioService, optional firebaseService
│   ├── types/                        # Shared TypeScript IELTS domain models
│   └── utils/                        # Pure IELTS scoring, streak engine & XP/achievement logic (+ unit tests)
```

---

## Security Notes

If you enable optional Firebase cloud sync in your own Firebase project, review `firestore.rules` and `security_spec.md` before deploying to production to ensure access rules match your project's quota and authentication settings.

---

## License

Apache-2.0
