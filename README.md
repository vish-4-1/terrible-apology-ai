# Terrible Apology AI 🙄💅

Short, sarcastic apologies powered by Next.js and a configurable LLM provider. The UI, animations, and one-sentence, three-emoji prompt stay the same whichever provider the operator selects.

## Getting started

Use Node.js 20.9+ (a supported Node LTS is recommended) and npm:

```bash
npm ci
# If you do not already have .env.local:
cp -n .env.example .env.local
# Add your selected provider's credentials to .env.local, then:
npm run dev
```

Open http://localhost:3000. Keep `.env.local` private. Never use `NEXT_PUBLIC_` for credentials. Existing installations with only `GROQ_API_KEY` continue to work without migration.

## Providers

| `LLM_PROVIDER` | Transport | Required settings | Default model |
| --- | --- | --- | --- |
| `groq` (default) | Existing Groq SDK | `GROQ_API_KEY` | `llama-3.1-8b-instant` |
| `demonroute` (opt-in) | OpenAI-compatible fetch | `DEMONROUTE_API_KEY`, `DEMONROUTE_MODEL` | None; select explicitly |
| `custom` (opt-in) | OpenAI-compatible fetch | `CUSTOM_LLM_BASE_URL`, `CUSTOM_LLM_MODEL` | None; select explicitly |

Only the selected provider is validated. Keys are never borrowed from other providers. There are no automatic retries or cross-provider fallbacks. All three paths have mocked tests; none has been live-verified as part of this integration.

### Groq (default)

```dotenv
GROQ_API_KEY=your-groq-key
# Optional:
LLM_PROVIDER=groq
GROQ_MODEL=llama-3.1-8b-instant
```

### DemonRoute (optional)

```dotenv
LLM_PROVIDER=demonroute
DEMONROUTE_API_KEY=your-demonroute-key
DEMONROUTE_MODEL=copy-a-current-model-id-from-the-provider
```

The fixed API base is `https://api.demonroute.com/v1`. Select a current chat model from the provider's catalogue or authenticated `/v1/models` discovery endpoint. The application does not fetch a catalogue automatically or assume the IDs in Issue #1 are valid. See [provider investigation](docs/provider-investigation.md) for sources and limitations. Documented compatibility does not prove live compatibility.

### Custom OpenAI-compatible service

```dotenv
LLM_PROVIDER=custom
CUSTOM_LLM_BASE_URL=https://your-provider.example/v1
CUSTOM_LLM_API_KEY=your-provider-key
CUSTOM_LLM_MODEL=your-model-id
```

The adapter sends non-streaming `{ model, messages }` requests to `/chat/completions` and reads `choices[0].message.content`. Bearer authentication is used only when `CUSTOM_LLM_API_KEY` is non-empty; authentication-free services may omit it. Configure a key whenever your service requires one.

A bare origin gets `/v1/chat/completions`; `/v1` and full `/v1/chat/completions` URLs are accepted without duplicate suffixes. Other API base paths are preserved. Repeated `/v1/v1` is rejected. URLs cannot contain user credentials, query strings, or fragments. Redirects are rejected.

For local Ollama or LM Studio development, use their OpenAI-compatible endpoint, for example `http://127.0.0.1:11434/v1`, an installed model ID, and an empty custom key if the server needs none. HTTP is allowed only with `NODE_ENV=development` and `localhost`, `127.0.0.1`, or `[::1]`. `npm run dev` sets development mode; production and remote endpoints require HTTPS. LAN HTTP addresses are deliberately unsupported. Model and API compatibility depend on the configured service.

### Environment reference

| Variable | Default / requirement |
| --- | --- |
| `LLM_PROVIDER` | `groq`; accepts `groq`, `demonroute`, `custom` |
| `GROQ_API_KEY` | Required only for Groq |
| `GROQ_MODEL` | `llama-3.1-8b-instant` |
| `DEMONROUTE_API_KEY` | Required only for DemonRoute |
| `DEMONROUTE_MODEL` | Required only for DemonRoute; no default |
| `CUSTOM_LLM_BASE_URL` | Required only for custom |
| `CUSTOM_LLM_API_KEY` | Optional custom bearer token; never inherited |
| `CUSTOM_LLM_MODEL` | Required only for custom |
| `LLM_TIMEOUT_MS` | `15000`; integer milliseconds from 1 to 120000 |

To switch providers, change `LLM_PROVIDER` and configure its required variables. To switch models, change that provider's model variable. Restart the server after changing environment settings. Clients cannot select providers, models, keys, or URLs.

## API and compatibility

`POST /api/apology` still accepts `{ "topic": "I forgot your birthday" }` and returns `{ "apology": "Generated apology" }`. Errors use `{ "error": "Safe message" }`, which the existing UI already handles.

Topics must be non-empty strings, not whitespace-only, and at most 2,000 JavaScript UTF-16 code units (emoji can count as more than one). Valid topics are passed unchanged into the original prompt. Invalid JSON returns 400. Empty or malformed model output now returns 502 instead of the previous placeholder apology. Generation parameters and the default Groq model are unchanged; output wording still depends on the model.

## Privacy and security

The selected service receives the topic and original application prompt. Routing providers may forward them to upstream inference hosts governed by separate retention policies. Do not enter confidential information without evaluating those policies. No anonymity, zero-retention, availability, or partnership guarantee is made here.

Credentials remain server-side behind `server-only` imports. Endpoints come only from trusted server configuration; never populate configuration from user input. Requests have bounded timeouts covering response consumption, no retries, no provider fallback, and no redirect following. The application does not log prompts, apologies, credentials, or raw upstream exceptions. Infrastructure and provider logging remain the operator's responsibility. Public deployments should enforce appropriate request-body limits, abuse controls, and spending limits at their hosting boundary; this change does not add user authentication or application-wide quotas.

## Troubleshooting

| Status | Meaning / operator action |
| --- | --- |
| 400 | Send valid JSON with a non-empty topic within the length limit |
| 429 | Selected provider rate-limited the request; retry later |
| 500 | Check provider spelling, required settings, URL restrictions, and timeout bounds; unexpected internal failures also use 500 |
| 502 | Check model ID and chat-completion compatibility; empty, malformed, or rejected requests and redirects cannot produce apologies |
| 503 | Check selected credentials, service availability, balance, or network access |
| 504 | Provider timed out; retry later or adjust the bounded timeout |

Client errors intentionally omit configuration values and upstream bodies. Groq rejects `DEBUG=true` because the existing SDK would log headers and content in that mode; unset it for safe operation. Configuration is checked lazily on valid requests, so a successful build alone does not validate credentials. No live calls are required to build or test.

## Development and testing

Run sequentially to limit memory usage:

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build
```

Tests compile server TypeScript using the existing compiler and use Node's built-in test runner with mocked fetch responses and dummy keys. `--conditions=react-server` enables the server-only imports in tests; do not use this flag to bypass client boundaries in the application. Generated `.test-build` files are ignored. Tests cover routing, key isolation, validation, original prompt and response contracts, redirects, timeout during transport/body reads, error sanitization, and absence of retries/fallback. They do not establish live provider compatibility or visual browser behavior.

The existing frontend has three ESLint errors (`no-explicit-any`, two `no-unescaped-entities`) and one `no-img-element` warning; this feature leaves the frontend unchanged. The production build's existing `next/font/google` usage needs access to Google Fonts.

## Adding a provider

The route validates input and calls `src/lib/llm/provider.ts`. `config.ts` reads trusted environment settings lazily. The `LLMProvider` interface accepts typed chat messages and returns text; `errors.ts` supplies safe failures. `prompt.ts` contains the original prompt.

For another compatible service, use the custom configuration first. If a named preset is justified, extend the provider type and selected-provider configuration and reuse `createCompatibleProvider`; DemonRoute follows this pattern without a redundant wrapper. For a different API, implement `LLMProvider` and register it in the factory. Keep credentials isolated, add mocked success/failure and destination tests, and document configuration and privacy implications. Do not add silent fallback or provider-specific prompt changes.
