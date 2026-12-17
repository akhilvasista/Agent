# Architecture and engineering decisions

## Workflow contract

| State | Input | Output / guard |
|---|---|---|
| Capture | Text, source date, optional image | Bounded input; image only in live mode |
| Extract | Untrusted evidence | Candidate objects with category, provider, amount, date and excerpt |
| Ground | Candidate and original evidence | Reject fabricated text excerpts; mark image transcription for manual review |
| Evaluate | Valid date or null | Overdue, due soon, on track, or needs review |
| Review | Candidate and source excerpt | User approves tracking and may correct provider/deadline |
| Track | Reviewed commitment | Stable id; duplicate detection; local browser persistence |
| Draft | Tracked commitment | Editable grounded follow-up, not delivered by the app |
| Resolve | User-provided confirmation | Record provenance and date; user-confirmed status |

## Separation of concerns

- `docs/engine.mjs`: pure functions shared by frontend and server. This makes domain policy testable without network access.
- `docs/app.mjs`: view state, capture controls, visible stage lifecycle, local persistence and human review. No API credential.
- `server/ai.mjs`: an optional interpretation tool. The model gets only the selected input, uses a strict JSON schema, and the application validates output and evidence. Evidence is untrusted; no model-generated tool calls can run arbitrary actions.
- `server/index.mjs`: HTTP boundary, allowlisted resources, bounded request sizes, origin checks and local rate limiting. Defaults to 127.0.0.1 rather than a public interface.

The current version is a bounded workflow agent. It does not use an unbounded agent loop, autonomous email delivery, a background queue, or a remote database. These are future architectural extensions, not existing capabilities.

## Date policy

Calendar days are represented as ISO dates in UTC. Explicit dates and simple calendar-day/week phrases can be evaluated by the local parser. Business-day dates and ambiguous promises are left unknown for human review. Due today and within three calendar days are due soon. Earlier days are overdue.

## Privacy and security threat model

- Evidence can include personal details. Redaction is recommended before upload. Local mode never sends selected evidence to the model provider.
- Live mode explicitly sends selected text/image to the localhost server, then the model provider with storage disabled in the API request. Provider data handling is subject to its policies.
- Generated fields and evidence are rendered as escaped text; model content is not executed.
- The model receives instructions to treat evidence as data. Exact quote matching mitigates hallucinated text evidence; it cannot guarantee factual correctness of all fields. Human review is mandatory.
- API keys live in server environment variables, never the bundle. The server is a local developer prototype, not an authenticated multi-tenant service.
- Image captures are processed only on explicit capture/analysis. Video tracks stop when leaving capture, closing camera, or unloading.
- No email, WhatsApp or financial integrations are configured. Drafts are copied manually; resolution is user-reported.

## Extending the system

A production service would need a durable evidence store and record versioning, authenticated accounts, encryption, consent and retention controls, background jobs with idempotent scheduling, delivery adapters with explicit approvals, observability, and a reviewed deployment and test strategy. Evaluate model extraction against a representative labelled evidence dataset before claiming accuracy.
