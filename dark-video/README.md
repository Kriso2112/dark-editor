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
- Optional DARK AI API URL in the app, health check, and mock-only server generation. The app deliberately refuses to call a configured paid provider until a dedicated cost-consent screen exists.
- Install prompt button where the browser supports the install prompt event.

## Not included yet
- DARK AI Worker is implemented in `dark-ai-worker/` but not deployed. The PWA can call its mock API; paid provider mode remains deliberately blocked in the app.
- No AI image/video generation, neural Polish TTS, music generation, or finished audio mixing pipeline. Browser speech preview is not a production voice track.
- Scene media and music files are stored in the browser's IndexedDB when supported. JSON stores names and project settings, not binary media. Re-select files after importing on another browser/device or after clearing site data.
- No server database, accounts, or cloud sync.
- No integration with DARK EDITOR timeline yet.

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

The editor now includes per-scene AI image/video generation controls, per-scene neural narration controls, and local WAV mixing with music fades. These controls require a backend implementing the endpoints in [AI-PROVIDERS.md](./AI-PROVIDERS.md). The current Worker does not yet implement those endpoints. No provider keys or paid services are configured. Generated media/audio are stored in the same browser profile; the current MP4 renderer is not yet wired to these generated binary assets.
