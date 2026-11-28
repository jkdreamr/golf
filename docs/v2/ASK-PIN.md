# Pin Intelligence provider decisions

Checked 2026-11-28 against the official docs:
[Quickstart](https://developers.openai.com/siwc/quickstart),
[ChatGPT plan usage in open-source apps](https://developers.openai.com/siwc/token-sharing-open-source),
[Registration and sign-in](https://developers.openai.com/siwc/token-sharing-open-source/sign-in),
[Preview limitations](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations),
[On your website](https://developers.openai.com/siwc/website) and the
[cookbook](https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt).

## Sign in with ChatGPT

**Use Focus → Ask ChatGPT for the copy-and-open workflow.**

Pin is a remotely hosted static PWA with no backend. None of the documented paths is
officially available to it at zero developer cost today.

| Path | What the docs say | Fit for Pin |
| --- | --- | --- |
| Identity sign-in on a website | "Currently available to selected commercial partners through a limited trial." Requires a requested `oaiapp_` client ID, an exact registered callback and a backend that exchanges the code and creates sessions. | No. Waitlisted, needs a server, and identity alone gives no model access. |
| ChatGPT plan usage, open-source flow | Documented "for open-source and locally hosted apps". Registration uses `client_id=dynamic_agent_client` with an HTTP loopback callback on `127.0.0.1` and a listener started before opening the system browser; credentials are stored in a protected local file. | No. A browser PWA served from Cloudflare Pages cannot run a loopback listener, and the docs route "paid or remotely hosted" apps to an interest form. A public repository does not make the hosted app qualify. |
| Hosted or paid apps | "Complete the interest form" / "join the waitlist". | Not available without OpenAI approval. |
| OpenAI API key | A separate API project and bill, with a browser-exposed key in a static app. | Optional BYO API provider with a browser-key warning, independent of ChatGPT. |

Additional constraints even after approval: Responses API only with `store: false` and
`stream: true`; many request fields and hosted tools are unsupported in the preview;
tokens need refresh handling and protected storage, which a browser origin cannot
provide as securely as the documented desktop/main-process pattern.

Revisit if OpenAI approves Pin through the interest form for remotely hosted use with a
public client and a non-loopback redirect. The copy-and-open workflow uses no OpenAI endpoint, unofficial ChatGPT URL parameters, scraped sessions or shared credentials.

## Copy and open ChatGPT

Focus → Ask ChatGPT:

1. Pick one question (for example "What should I practice for 30 minutes?").
2. Preview the compact context Pin will share: definitions, verified results from the
   local engine, sample sizes, denominators and the goal. No notes, course names,
   free text or raw records leave the device.
3. Copy it. Nothing is sent anywhere by Pin.
4. Open chatgpt.com in a new tab with the user's own account and paste.

Ask ChatGPT is hidden while any tournament round is being recorded. All core
functionality works offline without AI or an account.

## Pin Intelligence

Provider documentation and unauthenticated browser preflights were checked on 2026-11-28. The five POST endpoints accepted the production origin and the adapter's headers. A preflight verifies browser reachability, not live inference, project eligibility, quota, or billing. Rate headers are shown when exposed through CORS; the local request count remains visible independently.

| Provider | Verdict and chosen model | Published free allowance and terms |
| --- | --- | --- |
| [Gemini](https://aistudio.google.com/docs/models/gemini-3.8-flash) | Default selection for eligible developer use. `gemini-3.8-flash` is the newest stable Flash listed with zero-priced standard input and output and structured responses. Use a new AI Studio auth key. | [Rate limits](https://aistudio.google.com/docs/rate-limits) are project and model dependent and Google shows active limits in AI Studio. [Unpaid terms](https://ai.google.dev/gemini-api/terms) specify professional/business developer use, age 18+, approved regions, paid-only API clients in the EEA, Switzerland and the UK, and no sensitive, confidential or personal inputs. Unpaid requests may be reviewed and used to improve Google products. The free option cannot be presented as universally available to consumers. |
| [OpenRouter](https://openrouter.ai/nvidia/nemotron-3.5-super-vl:free) | `nvidia/nemotron-3.5-super-vl:free`, verified in the live model catalog with zero-priced input/output and structured output support. Restrict routing to endpoints supporting the schema and disallow training collection. If no route qualifies, fall back. | [Free model collection](https://openrouter.ai/collections/free-models) lists 20 RPM and 50 RPD without a credit purchase. The higher allowance requires qualifying purchased credit. See the [routing and data policies](https://openrouter.ai/docs/faq) and [terms](https://openrouter.ai/terms). |
| [Groq](https://console.groq.com/docs/model/openai/gpt-oss-20b) | `openai/gpt-oss-20b` supports strict [structured output](https://console.groq.com/docs/structured-outputs). Groq decommissioned the Llama 3 models on August 16, 2026 and [recommends GPT-OSS](https://console.groq.com/docs/changelog). | [30 RPM, 1,000 RPD, 8,000 TPM, 200,000 TPD](https://console.groq.com/docs/rate-limits). Groq documents exception retention and its [data handling](https://console.groq.com/docs/your-data) separately. |
| [OpenAI](https://developers.openai.com/api/docs/models/gpt-6.1-terra) | Optional BYO project key and `gpt-6.1-terra` with Responses API structured output and `store: false`. OpenAI advises against exposing API keys in client-side code. Use only if the owner accepts browser-origin exposure and pays from their own project. | No dependable free general quota for this configuration. [Account-specific limits](https://developers.openai.com/api/docs/guides/rate-limits), [auth guidance](https://developers.openai.com/api/reference/overview) and [service terms](https://openai.com/policies/services-agreement/). |
| [Anthropic](https://platform.claude.com/docs/en/models/haiku-5-5/overview) | Optional BYO Console key and `claude-haiku-5-5` with structured Messages output and the direct-browser header. The [official SDK](https://github.com/anthropics/anthropic-sdk-typescript) protects browser use by default. Keys only. | No dependable free Messages allowance. [Limits depend on the API organization and model](https://platform.claude.com/docs/en/api/rate-limits). A Claude consumer subscription is separate, and its [terms](https://www.anthropic.com/legal/consumer-terms) restrict automated consumer access. |
| [Chrome Prompt API](https://developer.chrome.com/docs/ai/prompt-api) | Optional local structured inference when `LanguageModel` is available. Test connection can initialize the download from a user gesture. | No API key, provider bill or published remote request allowance. Availability depends on Chrome, OS, storage and hardware. [Supported devices and download requirements](https://developer.chrome.com/docs/ai/get-started) exclude iOS and Android foundation-model APIs at verification time. |

Only explicit, bounded actions invoke a model. Each uses a single structured request per attempted provider and falls through when quota, credentials, connectivity or schema validation fail. Free configured providers may be used when the primary is unavailable. Paid fallbacks require a separate opt-in. AI is off by default and tournament recording blocks invocation, fallback output and note-draft application. Core data and note preparation still work offline outside tournament recording.

Gemini's explicit text opt-in sends a golf vocabulary projection, with identifiers and unrelated terms omitted. Other configured cloud providers may receive the text exactly as entered if permitted for that action. On-device Chrome can process the full text locally. Web Speech is a separate browser-controlled action that may use the platform's dictation service. Keys and short-lived, validated response caches live in a separate IndexedDB database, outside JSON backups. Browser storage protects keys from other origins. Scripts running on the same origin can access them.

Round stories, rationale and recaps assemble language from locally verified statements. The model chooses which facts to highlight and their order. Quick note proposes an editable draft. Pin checks that each suggested hole number and numeric stat appears in the source and requires explicit confirmation to apply the draft. Existing scorecard stats are protected against conflicting writes. The live Gemini smoke check runs only with `GEMINI_API_KEY` set.

## Design review

- **Taste Skill.** Kept the task copy literal and the current Pin type and spacing. Each entry has one primary job (prepare a draft, confirm, test or share), with no AI graphic or decorative card.
- **Emil Design Engineering, Animate, and Review Animations.** Kept draft and provider changes immediate. The shared sheet supplies the only entrance motion and its existing reduced-motion variant; focus lands at the review heading immediately.
- **Uizze UI Design and Anti-UI-Slop.** Kept Apple Settings' disclosure pattern in Pin's inset group, with credentials and destructive removal behind the same row. Used grouped review controls within the sheet so setup and capture have distinct tasks, and reviewed both at narrow and wide widths.
- **Vercel Web Design Guidelines.** Used labeled inputs and a native switch, a descriptive external link, live feedback, stable 44px controls and 16px mobile input text. WebKit exercises focus, narrow viewports and confirmation.
