# PromiseGap AI

**Promises made. Promises kept.**

An evidence-first commitment intelligence agent that turns support chats, receipts and service updates into a trackable timeline of promised outcomes.

[Interactive demo (GitHub Pages)](https://akhilvasista.github.io/Agent/) · [Architecture](ARCHITECTURE.md) · [Run locally](#run-locally)

> The public demo uses a transparent, rule-based text engine and fictional examples. Live multimodal AI runs through the included local backend with a configured OpenAI API key.

## The problem

Refunds, replacement shipments, repair appointments and warranty dates are often scattered across messages and documents. A missed promise can cost time and money. Tracking these commitments should not depend on memory or repeatedly explaining the same issue to support.

PromiseGap captures the evidence, identifies the commitment, calculates its deadline and helps the user prepare a grounded follow-up. Every external action stays under human control.

## Experience the agent

1. Open the [interactive showcase](https://akhilvasista.github.io/Agent/).
2. Select **Run live walkthrough** to investigate a fictional missing refund.
3. Inspect the exact source excerpt, extracted amount and calculated deadline.
4. Review the candidate and select **Confirm & track**.
5. Prepare a follow-up draft, review it, then copy it manually.
6. Add a real or fictional confirmation reference and mark the commitment resolved.

The responsive dashboard features an animated agent visualization, visible processing stages, urgency metrics, commitment filtering, evidence inspection, activity logs, browser-local persistence and JSON export. It does not automatically send messages.

## Agent capabilities

| Capability | Implementation |
| --- | --- |
| Evidence ingestion | Pasted text, local text files, image upload and webcam capture |
| Local analysis | Conservative pattern matching for common commitment categories, money and dates |
| Live AI extraction | OpenAI Responses API with strict structured outputs; image and text input |
| Evidence grounding | Exact source excerpt verification for text; manual review required for image transcriptions |
| Deadline intelligence | UTC calendar-day arithmetic, overdue/due-soon status, unknown deadline handling |
| Commitment memory | Browser-local persistence and deterministic deduplication |
| Human approval | Edit provider/deadline, explicitly confirm tracking, review/copy draft |
| Resolution | User-confirmed closure with evidence or reference |
| Observability | Recorded workflow events and visible processing stages |
| Privacy | No client-side API key, no automatic message delivery, no server-side evidence storage in this prototype |

## Architecture

```mermaid
flowchart LR
    A[Text or document image] --> B{Analysis mode}
    B --> C[Local text parser]
    B --> D[Local Node API]
    D --> E[OpenAI structured extraction]
    C --> F[Evidence validation]
    E --> F
    F --> G[Deadline evaluator]
    G --> H[Human review]
    H --> I[(Browser commitment store)]
    I --> J[Status monitor]
    J --> K[Follow-up draft]
    K --> L[User review and manual delivery]
    I --> M[User-confirmed resolution]
```

The model is responsible for interpreting unstructured evidence. Deterministic application logic performs date calculations, deduplication, state management and draft generation. The agent never assumes that an extracted promise is an independently verified transaction.

## Technology

**Frontend:** Native JavaScript ES modules, semantic HTML, responsive CSS, browser file and camera APIs

**Agent:** Deterministic evidence tools + optional multimodal OpenAI Responses API

**Backend:** Node.js 22+, built-in HTTP server, native fetch, request validation and bounded local rate limiting

**Verification:** Node test runner, mocked model adapter, HTTP integration tests, GitHub Actions

**Hosting:** Static GitHub Pages showcase; local backend for live AI

The zero-dependency browser implementation is deliberate: the demo runs from static hosting without a build pipeline, external JavaScript CDN or API key.

## Run locally

Requires Node.js 22 or later.

```bash
git clone https://github.com/akhilvasista/Agent.git
cd Agent
npm start
```

Open **http://127.0.0.1:8787**. The offline text engine is ready immediately.

### Enable live multimodal AI

Create a local `.env` file using `.env.example` as a template, then set your own API key and optionally the model. Never commit this file.

```bash
node --env-file=.env server/index.mjs
```

Open the local app, select **Capture evidence → Analysis mode → Live AI**, and analyze text or an image. Webcam capture requires camera permission. The model provider receives the selected evidence only when you deliberately run live analysis; redact sensitive details first. API use may incur charges.

The backend is intentionally bound to loopback. Do not expose it publicly without adding authentication, authorization, authenticated user limits and a deployment-specific origin policy.

### GitHub Pages

In this repository's **Settings → Pages**, choose **Deploy from a branch**, then **main** and **/docs**. Save. GitHub Pages will publish the static interface and local engine. If Pages has not yet been enabled, the demo link will not resolve until deployment completes.

Live AI is not hosted by GitHub Pages; use the local server for it.

## Verify the implementation

```bash
npm run check
npm test
```

The automated suite covers calendar arithmetic, exact evidence extraction, unknown business-day deadlines, deduplication, resolution recording, fabricated text evidence rejection, mocked model output, request validation, origin protection and unconfigured live-mode handling. No API credentials are required to run tests.

## Repository structure

```text
.
├── docs/
│   ├── index.html       # Interactive GitHub Pages showcase
│   ├── styles.css       # Responsive visual system and animations
│   ├── engine.mjs       # Evidence, deadline and commitment tools
│   └── app.mjs          # Agent UI, state and user review
├── server/
│   ├── ai.mjs           # Structured multimodal extraction adapter
│   └── index.mjs        # Local HTTP API and static serving
├── tests/               # Engine and HTTP/model-adapter tests
├── .github/workflows/   # Automated checks
├── ARCHITECTURE.md
└── package.json
```

## Design boundaries

- This is a portfolio prototype, not an external payment or legal verification service.
- Local extraction intentionally supports common text patterns, not general document intelligence. Users must review each commitment.
- Relative business-day deadlines are not guessed; unknown dates remain pending review.
- The demo monitors status while open; it does not run background cloud jobs or send scheduled notifications.
- Browser storage is not encrypted and can be cleared. Export records before clearing site data. Do not store secrets or unnecessary personal information.
- Live model integration is optional. The API adapter is covered by mocked tests, not a verified paid model request.
- All seeded examples are fictional.

## References

- [GitHub Pages publishing sources](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
- [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs)

**Evidence first. Human approval always.**
