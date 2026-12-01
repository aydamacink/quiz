# PostHog Audit Report

## Summary

This audit covered the client-side React/Vite integration and PostHog's server-computed project health findings. SDK installation and single-runtime initialization are sound, but wallet identity is not established or reset, browser capture lacks a first-party proxy, and PostHog reports several error-tracking and web-vitals follow-ups. No source files were changed; this audit created only `posthog-audit-report.md`.

**Counts**

- **Errors**: 2 (must fix)
- **Warnings**: 4 (should fix)
- **Suggestions**: 4 (nice to have)
- **Passes**: 7

Two workflow bookkeeping rows were pending when the report body was rendered and are not included in these severity counts.

**Problematic items** _(only `error`, `warning`, `suggestion` — no passes)_

| Severity | Area | Check | File | Details |
|----------|------|-------|------|---------|
| `error` | Identification | Stable distinct_id (not session UUID) | `src/App.tsx:197` | No `posthog.identify()` call exists, so authenticated wallet users are never assigned a stable `distinct_id`. |
| `error` | Identification | reset() called on logout / account switch | `src/App.tsx:347` | Wallet disconnect calls `disconnect()` without `posthog.reset()`; no reset call was found. |
| `warning` | Identification | identify() called before captures / flag evals | `src/App.tsx:197` | No `posthog.identify()` call exists; `quiz_started_button_click` is captured anonymously. |
| `warning` | Event Capture | Captures route through a reverse proxy | `src/main.tsx:19` | Browser capture uses the default EU PostHog ingest host rather than a first-party reverse proxy. |
| `warning` | Live Data | Source maps need review | — | The source-map recommendation is still computing; review it and upload build source maps if unresolved frames are reported. |
| `warning` | Live Data | Web vitals events missing | — | Confirm no `$web_vitals` events are arriving, then update `posthog-js` and enable `capture_performance.web_vitals`. |
| `suggestion` | Installation | SDK version up to date | `package-lock.json:8857` | Installed 1.455.4; latest is 1.456.2. |
| `suggestion` | Live Data | Error alerts not wired | — | No alert is wired for issue-created, issue-reopened, or issue-spiking error-tracking triggers. |
| `suggestion` | Live Data | Issue summaries disabled | — | PostHog reports error-tracking issue summaries are disabled. |
| `suggestion` | Live Data | Rate limits not configured | — | The rate-limit recommendation is still computing; review ingestion limits in Error tracking settings. |

## Recommended actions

1. **Identification · Stable distinct_id** — Authenticated wallet users are never identified with a stable ID. _Why it matters:_ Anonymous and authenticated activity can fragment across people, corrupting person counts, funnels, and retention. _Fix:_ Call `posthog.identify()` with the stable wallet/account identifier before the first authenticated capture near `src/App.tsx:197`. See [identifying users](https://posthog.com/docs/product-analytics/identify).

2. **Identification · Reset on disconnect** — The wallet disconnect flow does not clear PostHog identity. _Why it matters:_ A later user on the same device can be merged into the previous user's person profile. _Fix:_ Call `posthog.reset()` in the disconnect flow at `src/App.tsx:347`. See [resetting identity](https://posthog.com/docs/product-analytics/identify#reset-after-logout).

3. **Identification · Identify before capture** — The quiz-start event is captured before user identity is established. _Why it matters:_ Activation funnels and retention remain anonymous and cannot reliably join to the authenticated wallet. _Fix:_ Establish identity before `quiz_started_button_click` at `src/App.tsx:197`. See [identifying users](https://posthog.com/docs/product-analytics/identify).

4. **Event Capture · Add a reverse proxy** — Browser events go directly to the default EU ingest endpoint. _Why it matters:_ Tracking blockers can drop captures and undercount funnels, retention, and experiments. _Fix:_ Configure a first-party reverse proxy and point `api_host` at it in `src/main.tsx:19`. See [reverse proxy configuration](https://posthog.com/docs/advanced/proxy).

5. **Live Data · Review source maps** — PostHog's source-map recommendation is still computing. _Why it matters:_ Unresolved frames obscure failing source lines and can fragment error issues. _Fix:_ Recheck the recommendation and upload production source maps if unresolved frames are reported. See [source maps](https://posthog.com/docs/error-tracking/upload-source-maps).

6. **Live Data · Enable web vitals** — PostHog observed pageviews but no `$web_vitals` events in the recent lookback window. _Why it matters:_ Web analytics cannot report real-user performance or correlate poor performance with conversion. _Fix:_ Upgrade `posthog-js` and enable `capture_performance: { web_vitals: true }` in `posthog.init()`. See [web performance](https://posthog.com/docs/web-analytics/web-vitals).

7. **Installation · Update the SDK** — `posthog-js` 1.455.4 is one minor release behind 1.456.2. _Why it matters:_ Staying current preserves fixes and compatibility for capture, replay, and performance instrumentation. _Fix:_ Update the dependency and lockfile entry referenced at `package-lock.json:8857`. See [JavaScript SDK installation](https://posthog.com/docs/libraries/js).

8. **Live Data · Wire error alerts** — No alert is configured for new, reopened, or spiking error issues. _Why it matters:_ Exceptions may be recorded correctly but remain unnoticed long enough to affect more users. _Fix:_ Configure the three recommended triggers in Error tracking alerts. See [error tracking alerts](https://posthog.com/docs/error-tracking/alerts).

9. **Live Data · Enable issue summaries** — PostHog reports error-tracking issue summaries are disabled. _Why it matters:_ Triage takes longer when recurring failures lack an automatically generated summary. _Fix:_ Review and enable the issue-summary recommendation in Error tracking. See [error tracking](https://posthog.com/docs/error-tracking).

10. **Live Data · Configure rate limits** — The ingestion rate-limit recommendation is still computing. _Why it matters:_ Unbounded exception bursts can add noise and increase event volume without improving diagnosis. _Fix:_ Recheck the recommendation and configure project and per-issue limits where PostHog reports them missing. See [error tracking settings](https://posthog.com/docs/error-tracking).

## Full audit

### Installation

Whether the PostHog SDK is present, current, and initialized the way the framework expects. Everything downstream depends on this: a missing or stale SDK silently changes which events exist and which config options are honoured.

| Check | Status | File | Details |
|-------|--------|------|---------|
| PostHog SDK installed | `pass` | `package.json:13` | `posthog-js@1.455.4` |
| SDK version up to date | `suggestion` | `package-lock.json:8857` | Installed 1.455.4, latest 1.456.2; update by one minor release. |
| Initialization is correct | `pass` | `src/main.tsx:18` | Single browser initialization at the Vite entry point; the token is env-sourced and configured. |
| One initialization per runtime | `pass` | `src/main.tsx:18` | One `posthog.init()` site in the browser runtime. |

#### Assumptions and blind spots

The manifest and lockfile were checked, but the deployed bundle version was not independently observed. Static code confirms the init site but not that every deployment receives the expected environment values. Verify the SDK version and incoming events in the deployed environment after upgrading.

### Identification

Whether the same human maps to one stable `distinct_id` across sessions, runtimes, and logins. Identity defects are the most expensive kind to fix after the fact, because they corrupt person counts, funnels, and retention retroactively rather than going forward.

| Check | Status | File | Details |
|-------|--------|------|---------|
| Stable distinct_id (not session UUID) | `error` | `src/App.tsx:197` | No `posthog.identify()` call exists, so authenticated wallet users are never assigned a stable `distinct_id`. |
| identify() called before captures / flag evals | `warning` | `src/App.tsx:197` | No `posthog.identify()` call exists; `quiz_started_button_click` is captured anonymously. |
| Same distinct_id across client and server | `pass` | `src/main.tsx:18` | Single runtime. |
| reset() called on logout / account switch | `error` | `src/App.tsx:347` | Wallet disconnect calls `disconnect()` without `posthog.reset()`; no reset call was found. |

#### Assumptions and blind spots

The audit found no server PostHog runtime and treated wallet connection as the authentication boundary. A separate identity bridge outside the scanned `posthog.identify()` pattern could change that conclusion, though none was detected. Verify person profiles and wallet-switch behavior in live PostHog after adding identify/reset calls.

### Event Capture

Whether events are named consistently, reach PostHog reliably, and cover the moments the business actually reasons about. Gaps here don't break anything visibly; they just leave the questions you want to ask unanswerable.

| Check | Status | File | Details |
|-------|--------|------|---------|
| Event names are static and consistent | `pass` | `src/App.tsx:197` | All `posthog.capture()` calls use static string literals. |
| Captures route through a reverse proxy | `warning` | `src/main.tsx:19` | Browser capture uses the default EU PostHog ingest host rather than a first-party reverse proxy. |
| Key activation events captured | `pass` | `src/App.tsx:197` | No auth/billing paths detected; quiz activation is explicitly captured as `quiz_started_button_click`. |

#### Assumptions and blind spots

Static scanning cannot measure captures blocked by browsers or confirm that every event reaches ingestion. The absence of signup and billing flows was inferred from the current source tree. Verify event volume, property quality, and blocker loss in live PostHog after proxying ingest.

### Live Data

What PostHog itself has already flagged for this project, read from its recommendations and health checks. These come from ingested data rather than source code, so they catch problems no static scan can see — stack frames that never resolve, syncs that keep failing, alerts nobody wired up.

| Check | Status | File | Details |
|-------|--------|------|---------|
| Open findings in PostHog | `pass` | — | 5 open findings from PostHog. |
| Error alerts not wired | `suggestion` | — | No alert is wired for issue-created, issue-reopened, or issue-spiking triggers. |
| Issue summaries disabled | `suggestion` | — | PostHog reports error-tracking issue summaries are disabled. |
| Rate limits not configured | `suggestion` | — | The recommendation is still computing; review ingestion limits in Error tracking settings. |
| Source maps need review | `warning` | — | The recommendation is still computing; review it and upload source maps if unresolved frames are reported. |
| Web vitals events missing | `warning` | — | Confirm no `$web_vitals` events arrive, then update the SDK and enable web-vitals capture. |

#### Assumptions and blind spots

These findings reflect what PostHog has observed in the recent lookback window, so a project that has just started sending data, or one whose findings haven't been recomputed yet, can show a clean area without being clean. Two recommendations were still computing, so their final metrics and thresholds were unavailable. Recheck recommendations after computation completes and after new data arrives.

### Write report

Whether the local markdown audit artifact was created successfully.

| Check | Status | File | Details |
|-------|--------|------|---------|
| Create posthog-audit-report.md | `pending` | — | The row was pending when report content was rendered; it is resolved immediately after the file is written. |

#### Assumptions and blind spots

This workflow row describes report generation rather than analytics correctness. Verify the final file remains present at the repository root.

### Upload notebook

Whether the local report was mirrored into a shareable PostHog notebook.

| Check | Status | File | Details |
|-------|--------|------|---------|
| Write the report into a PostHog notebook | `pending` | — | The upload runs after the local report is complete. |

#### Assumptions and blind spots

This workflow row is resolved only after the notebook is read back and all report sections are verified.

## About this audit

The PostHog wizard runs this audit in stages: SDK installation → init correctness → identification → event capture → live data → this report. The early stages resolve checks against the project's source tree. The live-data stage reads what PostHog already computed from your ingested data — things no source scan can see, like whether stack frames actually resolve. Every result, pass or otherwise, is recorded in the ledger this report was generated from.

- `error` items break correctness now (events lost, identity broken). Fix first.
- `warning` items work today but cause subtle data-quality bugs. Fix when convenient.
- `suggestion` items are best-practice improvements with measurable upside.

Re-run `posthog-wizard audit` after applying fixes to refresh the ledger.
