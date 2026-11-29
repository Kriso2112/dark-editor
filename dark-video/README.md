# DARK VIDEO — editor workspace 0.4 + DARK AI API foundation

Mobile-first static PWA prototype for the DARK VIDEO workflow. This is a separate app surface and does not alter the existing DARK EDITOR.

## Run locally
Open index.html in a modern browser for the editor/demo features. Service-worker offline support and install prompts require HTTPS or localhost. GitHub Pages provides HTTPS when configured for the folder/repository.

## Included
- Responsive black-and-gold interface for Android and desktop.
- Brief form: topic, content type, duration, aspect ratio, tone, automatic/manual mode.
- Local storyboard and narration-outline templates (deterministic demo logic, not an AI model).
- Scene editing: title, narration, subtitles, visual description, duration, approval, reordering, deletion, and adding scenes.
- Per-scene image/video selection with browser preview; binary media is retained locally in IndexedDB for the same browser profile. JSON backups contain metadata only, so media must be selected again on another device/browser or after clearing site data.
- Audio files are also stored locally in IndexedDB and can be removed from the project.
- Voice preview through the browser SpeechSynthesis API, with saved voice/rate/volume preferences.
- Audio-file selection and preview with saved music volume and fade-in/fade-out preferences; these are editor settings, not yet a final audio-rendering pipeline.
- Splitting the script into editable scenes and an empty starter scene in manual mode.
- Version 2 project model with import compatibility for version 1 JSON.
- Local browser save/restore using localStorage, plus a library of up to 20 saved project copies with open/delete actions.
- Project JSON import/export, narration TXT export, and storyboard CSV export.
- PWA manifest, SVG app icon, service worker, and offline shell caching on HTTPS/localhost.
- Optional DARK AI API URL and session-only bearer token; mock storyboard endpoint plus cost-gated TTS/image/video provider proxy endpoints (provider and KV configuration required).
- Install prompt button where the browser supports the install prompt event.

## Not included yet
- DARK AI Worker is implemented in `dark-ai-worker/` but not deployed. The PWA can call its mock API; paid provider mode remains deliberately blocked in the app.
- Real AI image/video and neural Polish TTS require provider endpoints, secrets, verified PLN rates and the `AI_QUOTES` KV binding on the Worker. No provider is configured by default.
- Scene media and music files are stored in the browser's IndexedDB when supported. JSON stores names and project settings, not binary media. Re-select files after importing on another browser/device or after clearing site data.
- No server database, accounts, or cloud sync.
- The MP4 render service accepts uploaded image/video/audio assets and uses them in the final render. Binary assets are uploaded from the browser before the render job; keep the renderer private and authenticated.

## Safety and cost
The demo does not call external AI services and cannot incur provider charges. Future paid providers must be server-side, with a visible estimate and explicit approval before a job starts. Never put API keys in this folder or browser code.

## Offline and project storage
The service worker caches the app shell after the first successful online visit over HTTPS/localhost. Browser project storage is device- and browser-specific. Export JSON backups regularly. JSON backups include project structure and settings, but not binary image, video or audio files.

## DARK AI backend foundation\nSee `../dark-ai-worker/README.md` for Worker routes, local setup, secret handling, and explicit cost-consent gates. The provider route remains disabled by default; no API key or paid service has been configured.\n\n## Next milestones
1. Add and verify a server-side DARK AI API and a replaceable text-provider adapter.
2. Generate structured Polish scripts and scene plans with validation and explicit cost approval.
3. Add approved asset generation and Polish voice as optional, cost-gated steps.
4. Integrate approved scenes into DARK EDITOR and test export on real Android hardware.


## AI production features

The editor includes per-scene AI image/video generation controls, per-scene neural narration controls, and local WAV mixing. The DARK AI Worker now implements authenticated proxy routes with one-time, server-priced consent tokens; configure the `AI_QUOTES` KV binding, provider endpoints, provider secrets and verified PLN rates as described in [AI-PROVIDERS.md](./AI-PROVIDERS.md). The render service accepts actual binary assets uploaded from the browser and can use scene images/video, per-scene voice audio and music in the final MP4, including music ducking. No providers or paid services are configured by default; no deployment has been performed.
