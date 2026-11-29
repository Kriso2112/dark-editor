# DARK VIDEO — implementation status

Updated: 2026-11-29
Branch: feature/dark-video-editor-complete (based on feature/dark-video-secure-staging-hardening)
Pull request: https://github.com/Kriso2112/dark-editor/pull/16 (draft).

## Implemented in this branch

- Mobile-first black-and-gold PWA with topic, category, duration, format and tone controls.
- Local storyboard and narration-outline templates, scene editing and automatic browser project persistence.
- Project JSON, script TXT and storyboard CSV exports.
- PWA manifest, offline app shell and install prompt where supported.
- Existing DARK AI Worker foundation with mock mode and paid-provider safeguards.
- Separate Docker render service; it is deliberately not hosted inside Cloudflare Workers.
- FFmpeg H.264/AAC MP4 renderer for 16:9, 9:16 and 1:1.
- Multi-part rendering: each scene is rendered as a normalized MP4 segment, all segments are concatenated into one final file, and a single global audio mix plus continuous Polish subtitle timeline is applied after joining.
- Local Polish synthetic speech through eSpeak NG.
- Original generated scene-card graphics with the scene title and narration text burned into the video.
- PWA MP4 export flow that queues the edited scene manifest, displays progress, restores job status after reload and downloads the completed MP4.
- Render-service bearer-token authentication for every API endpoint, constant-time token comparison, exact-origin CORS allowlist and Authorization preflight support.
- Per-IP request/job rate limits, strict positive-integer configuration validation, output-size and total-storage ceilings, a single-process filesystem lock and a production requirement for a 32-byte minimum token.
- Production disables the legacy synchronous render endpoint; expensive renders must use the bounded asynchronous queue. The synchronous route remains available only when explicitly enabled outside production.
- Session-only PWA token handling; after reload, the user re-enters the token before the app polls the restored job.
- Private staging Compose profile with loopback-only port binding, read-only container filesystem, dropped capabilities, no-new-privileges, PID/CPU/memory limits and persistent job volume.
- Private staging and Android test runbook plus a safe environment-variable template.
- Multi-part limits: 120 scenes, 120,000 total narration characters, 10,000 characters per scene and 10 minutes measured from generated speech.
- Node tests for render service and Playwright test for the MP4 download flow.
- GitHub Actions workflow extended to run browser, Worker and renderer tests and build the renderer Docker image.

## Important limitations

- Without provider-generated or user-uploaded assets, the renderer uses designed scene cards. The render pipeline now accepts uploaded scene images and video clips, but no AI asset provider has been configured.
- Without a generated TTS asset, the renderer falls back to synthetic eSpeak NG. The render pipeline accepts a per-scene uploaded neural TTS track, but no TTS provider has been configured.
- Without an uploaded music file, the renderer uses its ambient fallback. Uploaded music can now be mixed with narration using gain, fades and sidechain ducking; no licensed music library is configured. Subtitles are currently generated from the Polish narration and embedded as a single MP4 subtitle track; standalone SRT/VTT export and fine-grained word-level timing are not implemented.
- Script generation is still template/demo based unless the separately configured paid AI provider is enabled through a future cost-consent interface.
- Rendering supports an asynchronous filesystem-backed queue with progress, retry from the beginning and MP4 download. It is single-instance/single-host; the filesystem lock is not distributed coordination. There is no cancellation, account-based authorization, distributed locking, resumable segment checkpointing or load/stress-test result. Completed/failed jobs are pruned after 7 days, with a 100-job cap. Long renders require persistent mounted storage.
- The renderer has not been deployed. The new Compose profile and runbook prepare a private staging host; they do not deploy it or make the service publicly accessible.
- No paid AI service, API key or secret was configured.
- Automated tests now cover a two-part MP4 render and verify video, audio and subtitle streams, plus the 120-scene limit. The final CI result for this new branch is not yet confirmed.
- The output has not yet been verified on a physical Android device.
- No merge to main, staging deployment or production deployment has been performed.

## Remaining work before first-film release

1. Improve script generation with factual source checking and a visible cost/consent gate.
2. Add scene image/video assets with licence/source tracking.
3. Add natural Polish TTS options and synchronized subtitle generation.
4. Add licensed/original music and volume ducking under narration.
5. Add cancellation and resumable segment checkpoints; consider distributed coordination only if multi-host operation becomes necessary.
6. Add account-based authorization, host-level quotas, monitoring, backup/retention policy and a reverse-proxy/WAF review before any public hosting.
7. Run the new CI suite, then deploy only to private staging after a host and TLS reverse proxy are configured.
8. Test a complete 60–90 second film on a real Android phone; verify video/audio/subtitle playback, aspect ratios, download, reload recovery and controlled restart recovery.

## Completion rule

Do not report a percentage for the whole product based only on code additions. Do not call the first release complete until a user can enter a topic, obtain a complete film without timeline editing, download the MP4 and play it on Android.


## Kolejka renderowania — etap przygotowany do testów

- PWA dodaje render do kolejki przez `POST /api/render/jobs`, odczytuje status i procent postępu oraz udostępnia pobranie MP4.
- Zadania i gotowe pliki są zapisywane w katalogu danych renderera; po restarcie zadania przerwane wracają do kolejki.
- Nieudane zadanie można ponowić. Ponowienie oraz odzyskanie po restarcie zaczyna render od początku, a nie od ostatniej klatki.
- Istniejący synchroniczny endpoint `POST /api/render` pozostaje dla zgodności.
- Kolejka obsługuje jedną instancję renderera i do 25 oczekujących zadań. Przechowuje do 100 zadań, a ukończone/nieudane starsze niż 7 dni usuwa przy starcie usługi lub przyjmowaniu kolejnego zadania. Nie ma jeszcze anulowania ani obsługi wieloinstancyjnej.
- Poprawki bezpieczeństwa i przygotowanie prywatnego stagingu są na osobnej gałęzi; PR zostanie otwarty jako draft do gałęzi `feature/dark-video-first-film-mvp`. CI musi przejść przed uznaniem ich za zweryfikowane.
- W Dockerze dane kolejki są zapisywane pod `/data/render-jobs`; wymagany jest trwały wolumen `/data`. Nie wykonano deployu ani testu na fizycznym Androidzie.


## DARK VIDEO editor workspace — 2026-11-29

- Per-scene narration, subtitle text, visual description, duration, approval, ordering, deletion and media selection.
- Browser preview of selected scene images/videos, with binary files stored locally in IndexedDB where supported.
- Browser speech preview with selected available voice, rate and volume preferences.
- Local music selection and preview, saved volume/fade preferences, and remove control; the final audio mix is not yet connected to this editor workspace.
- Script-to-scenes splitting and an empty starting scene in manual mode; manual mode stays local even if an API URL is configured.
- Version 2 project model with version 1 JSON import compatibility.
- Local project library for up to 20 saved copies, with open and delete actions.
- Project JSON includes structure and settings, not binary media. IndexedDB media is retained in the same browser profile; JSON imports on another device require selecting the media again.
- Updated the PWA shell cache to v8 and enabled browser-test workflow triggers for this branch and its pull request target.
- Playwright browser CI: 30 tests passed on the current editor feature branch (2026-11-29). This is automated browser coverage, not physical-device verification.

This remains an editor workspace milestone, not a finished production service: AI asset generation, neural Polish TTS, final audio mixing, public renderer deployment and MP4/Android verification are not claimed as complete.


## AI production integration — 2026-11-29

- Added per-scene controls to request AI-generated still images or video clips from the configured DARK AI server. Returned files are checked for MIME type and size, attached to the selected scene, and stored in IndexedDB.
- Added per-scene neural Polish narration generation through a server endpoint. Audio files are stored per scene and restored from IndexedDB in the same browser profile.
- Added local WAV mixing: generated narration tracks are placed in scene order, mixed with the selected music file, and music fade-in/fade-out and volume settings are applied in an OfflineAudioContext render.
- Added a mandatory server quote preflight before each AI generation. Paid jobs require an explicit confirmation of the quoted amount and a one-time consent token from the server. If no quote is returned, the generation is blocked.
- Added `dark-video/AI-PROVIDERS.md` defining the server API contract, pricing-consent rules, file types and provider security requirements.
- Added Playwright coverage for quoted-cost confirmation, blocked generation without a quote, AI image assignment and per-scene TTS file creation.
- **Not yet production-complete:** the DARK AI Worker now implements the quote/TTS/image/video proxy endpoints, but no provider URL, provider key, verified price table or Durable Object deployment has been configured. Real TTS/images/videos will remain unavailable until those server settings are completed. No paid service or key has been started.
- **Final render integration implemented in code:** the PWA uploads actual scene media, voice tracks and music to the authenticated renderer; the renderer uses them in the MP4 mix. This pipeline still requires private deployment and end-to-end testing.
- The latest browser CI run for the new tests is still in progress; do not report the added tests as passed until GitHub Actions finishes.


## AI gateway and full media-to-render integration — 2026-11-29

- Implemented authenticated DARK AI Worker proxy routes for Polish TTS, image and video binary outputs, plus `POST /api/ai/quote`.
- Quotes are calculated server-side from explicit PLN rate variables. A short-lived token is stored in the `AIQuoteGuard Durable Object `AI_QUOTE_GUARD`` Durable Object, bound to the exact endpoint and payload hash, and consumed atomically before provider invocation to prevent replay.
- Added separate provider URL/API-key configuration for TTS, image and video. The Worker accepts synchronous raw binary responses only; asynchronous video providers still need a vendor-specific adapter.
- Updated CORS to permit the cost-consent header. Provider credentials remain server-side; the PWA access token remains session-only.
- Added authenticated binary asset upload to the render service. The PWA now uploads scene images/videos, per-scene neural voice audio and the selected music file before creating a render job.
- The MP4 renderer now uses uploaded scene images or looping video clips; uses uploaded TTS audio instead of eSpeak when a scene voice asset is supplied; uses scene-specific subtitles; mixes the uploaded music under narration with volume, fade-in/fade-out and sidechain ducking. If no visual or voice asset is supplied, the legacy scene card and eSpeak fallback remain available.
- Added integration tests for one-time quote use/replay protection and for composing an MP4 with uploaded image, voice audio and music.
- CI now runs browser tests, DARK AI Worker tests and renderer/FFmpeg tests. FFmpeg and eSpeak NG are installed in the workflow.
- **Not yet production-ready:** no Cloudflare Durable Object binding, provider URL, provider key, price table, AI access token, renderer host or production secrets have been configured. No service has been deployed and no paid request has been made. The Worker cannot produce real assets until a supported provider is selected and configured.
- **Provider adapter limitation:** current AI gateway expects providers to return raw binary output synchronously. A video provider that returns an asynchronous job ID or a JSON URL needs a dedicated adapter before it can be connected.
- **Renderer operations limitation:** uploaded assets count against persistent renderer storage and currently have no automatic garbage collection. Keep the renderer private and monitor storage until a reviewed retention job is added.
- Full GitHub Actions CI passed on commit `db240691`: 33 Playwright browser tests, 9 DARK AI Worker tests and 16 renderer/FFmpeg tests (58 total). This is automated CI coverage, not a physical Android test.
