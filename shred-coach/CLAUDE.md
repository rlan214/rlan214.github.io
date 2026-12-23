# Shred Coach

Single-file iPhone Home Screen workout app (`index.html`) with an offline service worker (`sw.js`), served by GitHub Pages.

## Versioning rule (every change)

Every change to shred-coach must bump the app version (patch for fixes, minor for features), add a What's new entry, and update the service worker cache name before committing.

How, in this codebase:
- `APP_VER` near the top of the main `<script>` in `index.html`. Fixes: +0.0.1 (2.1 → 2.1.1). New features or workouts: +0.1 (2.1 → 2.2).
- Add an entry at the **top** of `WHATS_NEW` (right below `APP_VER`): `{v, d:"Mon D, YYYY", items:[plain-words changes]}`. The header shows `SHRED 2.0 · App v<APP_VER> · <date of newest entry>`. "SHRED 2.0" is the course program name: never change it.
- The service worker cache name follows automatically: `index.html` registers `sw.js?v=<APP_VER>` and `sw.js` names its cache `shred-coach-v<version>`. Bumping `APP_VER` is what updates the cache name. Don't hard-code a version in `sw.js`.

## Don't break
- Logs live in localStorage key `shredcoach` (written by `put()`). Cloud backup is opt-in per phone (Guide → Backups): state in `shredcoach_sync`, one Firestore doc `shred/<private code>`, plain REST, whole backup stored as one JSON string (Firestore rejects nested arrays). Never put a real code in this public repo, never add a list permission to the rules, and keep `merge3()` as the only way cloud data reaches `S.data`.
- Never rename existing record keys (`day-*`, `ex-*`, `q-*`, `slrun`, `settings`).
- Offline use: any new local file the page loads must be added to `PRECACHE` in `sw.js`.
