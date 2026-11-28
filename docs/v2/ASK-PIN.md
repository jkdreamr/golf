# Ask Pin: Sign in with ChatGPT feasibility

Checked 2026-11-28 against the official docs:
[Quickstart](https://developers.openai.com/siwc/quickstart),
[ChatGPT plan usage in open-source apps](https://developers.openai.com/siwc/token-sharing-open-source),
[Registration and sign-in](https://developers.openai.com/siwc/token-sharing-open-source/sign-in),
[Preview limitations](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations),
[On your website](https://developers.openai.com/siwc/website) and the
[cookbook](https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt).

## Verdict

**Do not build direct integration now. Ship the export-to-ChatGPT fallback.**

Pin is a remotely hosted static PWA with no backend. None of the documented paths is
officially available to it at zero developer cost today.

| Path | What the docs say | Fit for Pin |
| --- | --- | --- |
| Identity sign-in on a website | "Currently available to selected commercial partners through a limited trial." Requires a requested `oaiapp_` client ID, an exact registered callback and a backend that exchanges the code and creates sessions. | No. Waitlisted, needs a server, and identity alone gives no model access. |
| ChatGPT plan usage, open-source flow | Documented "for open-source and locally hosted apps". Registration uses `client_id=dynamic_agent_client` with an HTTP loopback callback on `127.0.0.1` and a listener started before opening the system browser; credentials are stored in a protected local file. | No. A browser PWA served from Cloudflare Pages cannot run a loopback listener, and the docs route "paid or remotely hosted" apps to an interest form. A public repository does not make the hosted app qualify. |
| Hosted or paid apps | "Complete the interest form" / "join the waitlist". | Not available without OpenAI approval. |
| OpenAI API key | Developer-funded inference or a browser-exposed secret. | Ruled out by the brief. |

Additional constraints even after approval: Responses API only with `store: false` and
`stream: true`; many request fields and hosted tools are unsupported in the preview;
tokens need refresh handling and protected storage, which a browser origin cannot
provide as securely as the documented desktop/main-process pattern.

Revisit if OpenAI approves Pin through the interest form for remotely hosted use with a
public client and a non-loopback redirect. Until then Pin uses no OpenAI endpoint,
no unofficial ChatGPT URL parameters, no scraped sessions and no shared credentials.

## What ships instead

Focus → Ask ChatGPT:

1. Pick one question (for example "What should I practice for 30 minutes?").
2. Preview the compact context Pin will share: definitions, verified results from the
   local engine, sample sizes, denominators and the goal. No notes, course names,
   free text or raw records leave the device.
3. Copy it. Nothing is sent anywhere by Pin.
4. Open chatgpt.com in a new tab with the user's own account and paste.

Ask ChatGPT is hidden while any tournament round is being recorded. All core
functionality works offline without AI or an account.
