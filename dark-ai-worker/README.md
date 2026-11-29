# DARK AI Worker — authenticated provider gateway

Cloudflare Worker API for DARK VIDEO. The Worker is not deployed and contains no credentials. AI providers are optional and remain unavailable until their URLs, server-side secrets, price variables, and the one-time quote Durable Object are configured.

## Routes

- `GET /api/health` — public status; lists which adapters and quote storage are configured without revealing secrets.
- `POST /api/generate` — existing deterministic mock storyboard endpoint. Paid script generation remains disabled in the editor.
- `POST /api/ai/quote` — authenticated quote calculation and short-lived one-time consent token.
- `POST /api/ai/tts` — authenticated binary audio proxy.
- `POST /api/ai/image` — authenticated binary image proxy.
- `POST /api/ai/video` — authenticated binary video proxy (synchronous provider response only).

All AI routes require `Authorization: Bearer <DARK_AI_ACCESS_TOKEN>`. Asset generation additionally requires the one-time token in `X-AI-Cost-Consent` and matching `costQuoteId` in the JSON body.

## Provider adapters

This Worker deliberately uses configurable HTTPS provider endpoints rather than hard-coding one vendor's changing API schema. Each configured endpoint must accept the DARK VIDEO JSON payload and return the final media bytes directly with a supported Content-Type. Async providers that return job IDs or JSON-wrapped URLs need a vendor-specific adapter before they can be used.

Required Worker variables/secrets:

| Service | URL variable | Secret | Price variable |
|---|---|---|---|
| Polish neural TTS | `AI_TTS_URL` | `AI_TTS_API_KEY` | `AI_TTS_PRICE_PER_1000_CHARS_PLN` |
| AI image | `AI_IMAGE_URL` | `AI_IMAGE_API_KEY` | `AI_IMAGE_PRICE_PLN` |
| AI video | `AI_VIDEO_URL` | `AI_VIDEO_API_KEY` | `AI_VIDEO_PRICE_PER_SECOND_PLN` |

Prices are configured in PLN. TTS is priced per 1,000 characters, image generation per image, and video per requested second (clamped to 1–30 seconds). The server calculates the amount and shows it to the user before the provider is called. Do not enter guessed prices: set values from the actual provider account's pricing, including currency conversion and taxes if applicable. This simple price table is not suitable for variable/usage-based billing unless the provider guarantees the configured amount.

The provider endpoint receives the original request JSON with its server-side provider bearer key. It must return raw media bytes:
- TTS: `audio/mpeg`, `audio/wav`, or `audio/ogg`, max 25 MiB.
- Image: `image/png`, `image/jpeg`, or `image/webp`, max 25 MiB.
- Video: `video/mp4` or `video/webm`, max 200 MiB.

No API key is ever sent to the browser or committed to Git.

## Atomic one-time quote storage

The Worker uses the `AIQuoteGuard` Durable Object, configured in `wrangler.jsonc`. Its storage transaction consumes each quote token atomically, so two simultaneous requests cannot both redeem the same approval. Tokens expire after five minutes and are tied to the exact endpoint and payload hash.

The Wrangler configuration includes the Durable Object binding and the first SQLite-class migration. Keep this binding enabled in every deployed environment. If the binding is missing, quote creation fails closed.

## Secure setup checklist

1. Configure exact `ALLOWED_ORIGIN` for the deployed HTTPS PWA origin.
2. Set `DARK_AI_ACCESS_TOKEN` as a strong Worker secret (generate a unique random value of at least 32 bytes).
3. Configure the `AIQuoteGuard` Durable Object binding named `AI_QUOTE_GUARD` from `wrangler.jsonc`.
4. Configure only the providers you intend to use; add their HTTPS URLs, API secrets, and verified PLN price values.
5. Keep all paid provider secrets on the server. Never place them in browser code or project JSON.
6. Verify `GET /api/health` reports the expected adapter booleans and quote storage.
7. Test a quote, confirm its amount, generate one test asset, and verify that replaying the same token fails.
8. Keep paid generation disabled until a human has reviewed provider pricing and the production account's spending limits.

## Local development and tests

Install Wrangler in this folder and run `npx wrangler dev`. Use a local `.dev.vars` file for secrets; never commit it. The quote Durable Object binding must be configured for quote tests against a local Worker.

From the repository root run `npm run test:dark-ai`.

## Important limitations

- The Worker has not been deployed and no provider has been selected, configured, or called.
- The generic adapter expects synchronous raw-file responses. Providers with asynchronous video jobs, JSON-wrapped URLs, callbacks, or vendor-specific payload formats require a dedicated adapter.
- Quote correctness depends on the configured provider price values. The Worker cannot independently verify a vendor's invoice.
- Paid script generation at `/api/generate` remains disabled in the PWA until its own exact quote-and-consent flow is implemented.
- Binary scene, voice and music assets are uploaded to the separate render service and incorporated into final MP4 output; the Worker does not render films.
