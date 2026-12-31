<img align="right" src="public/scholar.webp" width="142" alt="BandQuest scholar owl wearing headphones">

# BandQuest

An offline-first IELTS Academic practice app for Android and the web. Built by [Shafayet Rahman](https://github.com/ShafayetCodes).

Pick a skill, finish a short lesson and retry just the questions you missed. A timed test lets you put those skills together.

<p align="center">
  <img src="docs/learning-path.png" width="30%" alt="Choose a skill or start the next lesson">
  <img src="docs/answer-feedback.png" width="30%" alt="Read the explanation after checking an answer">
  <img src="docs/lesson-complete.png" width="30%" alt="See the result and retry a missed question">
</p>

## What you can practise

| Skill | Practice |
| --- | --- |
| Listening | Follow directions, notice corrections and identify details. Adjust playback speed or open the transcript. |
| Reading | Match headings, recognise paraphrases and distinguish false statements from missing information. |
| Writing | Describe trends, assemble sentences and develop an argument with a short paragraph. |
| Speaking | Rehearse Parts 1–3 with timed prompts, notes and an editable transcript. |

The curriculum includes 12 lessons, 26 questions and four timed practice tests. Learners can set a target band, track daily XP and earn badges. A focused retry preserves the original result and awards no extra XP.

## Design decisions

- **Start with real progress.** New profiles are empty. An overall estimate appears only once there is evidence for all four skills. Older profiles can still include sample results. Export a backup before resetting one.
- **Make the next step clear.** A skill filter changes both the learning path and the recommended lesson. Finishing a skill brings back the lesson with the lowest best score.
- **Keep practice available offline.** The Android app bundles the interface, curriculum and fonts. The web app caches resources after its first successful load. Speech playback and dictation depend on available device services and language packs. Text alternatives remain available.
- **Keep scores in context.** BandQuest is an independent practice tool. Estimates are based on short exercises and text analysis. They cannot certify exam readiness or assess pronunciation from audio.

## Run locally

Use Node.js 22.13 or newer in the 22.x series and npm. The Android workflow uses the same dependency resolution settings.

```sh
npm install --legacy-peer-deps
npm run dev
```

Open [localhost:3000](http://localhost:3000). Lessons, tests, local feedback and JSON backups work without credentials.

## Check the build

```sh
npm run lint
npm test
npm run build
npm run preview
```

The test suite covers scoring, streaks, achievements, backup round trips, first-run state, skill selection, answer keys and Firestore rule checks. Production web assets are written to `dist/`.

## Android

The [Android build workflow](.github/workflows/build-android-apk.yml) uses Capacitor 7 and Java 21. In GitHub Actions, select **Build Android APK**, choose **Run workflow** and select the branch to test. Download **BandQuest-IELTS-Android-APK** from the completed run and extract the ZIP.

The [native sync hook](native/sync.mjs) registers a small [Android backup plugin](native/BackupPlugin.java) and applies the launch theme. Android's system file picker lets learners save a JSON backup to a folder they choose without granting broad storage access.

The debug APK uses the application ID `com.bandquest.ielts`. A separately installed web app has its own storage. To transfer progress, open **Save & sync**, export the JSON backup and import it in the other installation. A debug build is for testing. Keep release keys and passwords outside Git.

## Data and optional services

Progress and transcripts stay in local storage by default. Dictation uses the device's speech service, which may process audio online. A full JSON backup can contain your transcripts.

The optional Express server reads `GEMINI_API_KEY` for online feedback. Optional Firebase authentication and manual summary backup require a configured project. See [the security notes](security_spec.md) and [Firestore rules](firestore.rules). Neither service is configured in the standalone debug build.

## Technology and licence

React 19, TypeScript, Vite, Tailwind CSS, Capacitor, Express and optional Firebase services.

Apache-2.0. Nunito and DM Sans are distributed under the [SIL Open Font License](public/licenses/).
