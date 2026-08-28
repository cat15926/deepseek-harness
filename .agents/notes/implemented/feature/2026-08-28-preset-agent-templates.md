# Agent Note: Preset agent templates over the settings seam

Status: implemented

English | [中文](2026-08-28-preset-agent-templates.zh.md)

## Problem

Team composition is either model-driven (`spawn_teammate` with ad-hoc text) or file-driven (hand-edited user-root presets). A user shaping a recurring role — a reviewer persona with a checklist skill, a fixed model, and no shell — has no durable, form-editable artifact, and teammates cannot diverge from the Lead's model route because `SpawnTeammateRequest` never carried the per-child seam's persona, tool filter, or agent options.

Authoring needs a browser write path, but the shipped settings surface deliberately never edits composition text from the browser: `agentPreset.copy` is ids-only, and the only other preset write is an external editor. Any template authoring must therefore add its own structured write without widening the composition-text attack surface.

## Decision

Templates are records in one `team-agents` settings namespace — `templates: Record<id, TeamAgentTemplate>` under a schemastery schema with a `validate` hook (kebab-case ids excluding `lead`, `allow` XOR `deny`, no `{{` in persona or skill text, kebab-case skill names). The settings seam supplies everything the authoring path needs: schema-validated revision-fenced writes, the file provider's persistence, and the browser scope's `set(field, value)` — so the fork adds no new RPC surface.

`dsh-experimental-team-agents` owns the domain: `spawnPlanFrom` derives the complete spawn inputs (persona folds every skill document into the standing persona section so skills survive compaction; the prompt is the template's verbatim spawn prompt or a fixed deterministic briefing), `rowsForFilter` maps tool names to composition rows, and a row-oriented transformer materializes each `sessionUse` template into the writable preset root — persona row replaced, denied rows disabled with `!!js` platform expressions collapsed to literal `true`, the skill directory wired through `customSkillDirs`, plus a `.team-agent.json` marker. The transforms splice whole row blocks and edited lines out of the loader-dialect text; they never parse-and-reserialize, because `!!js` function values cannot round-trip. A committed settings change re-syncs every template; a foreign directory (no marker) is warned and skipped, and deletion never removes a materialized preset.

The upstream `agent-team` package gained three optional `SpawnTeammateRequest` fields — `persona`, `toolFilter`, `agentOptions` — passed through in `spawnAdmitted` to `startContinuable`, whose request contract already accepted all three and persists them in the child descriptor for cold resume. `command-team` gained `/team spawn <template-id> [as <name>]` (Lead-only, fresh context, spawn provider), reading the namespace through `ctx.settings.get` and dispatching the derived plan.

The browser surface lives in `client-ui-team`: a `settings.section#team-templates` page (card list, delete confirmation, full editor modal with tool chips, skill documents, model selects over `llm.models`, base-preset select) writing through a bound settings scope, and the dock's add-teammate modal dispatching `/team spawn`. Client-side copies of the slug derivation and tool-name catalog keep host runtime values out of the browser bundle (the purity gate forbids cross-plugin value imports); both pairs change together by comment cross-reference.

## Alternatives considered

**Templates as preset directories authored by form.** Rejected: the browser would write composition text, widening exactly the surface the shipped ids-only `copy` contract closes. Structured records under the settings seam keep the write schema-validated and revision-fenced.

**A projection or mux channel for the library.** Rejected: templates need authoring and revision fencing, which the settings seam already owns; a projection adds a second derived channel for the same facts.

**Exposing model and persona on the model-facing `spawn_teammate` schema.** Deferred: human-authored templates entering through `/team` keep one trust boundary; model-selected personas would widen prompt-injection surface without a confirmation loop.

**Per-child preset join for teammate skill catalogs.** Deferred: `applyChildComposition` joins the Lead's preset; a per-child join changes the stable subagent package's mount semantics. Skills riding the persona section preserve the compaction guarantee today, with `deny: ['skill']` hiding the skill tool entirely.

**Full-record merge for concurrent template edits.** Deferred: the client scope fences per-field writes, and one template save writes the whole `templates` record under one revision; two browsers editing two templates serialize rather than merge.

## Testing

Package suites pin the schema and validate rejections, the tool-row mapping and its unapplicable reporting, every transformer branch over the real standard composition (persona splice, absent/present/`!!js` disabled lines, `customSkillDirs` insert/append/deduplicate), the materializer's golden file set, idempotent regeneration, and the free/ours/foreign collision classes, the spawn plan (persona+skills folding, verbatim and default prompts, model pass-through), and `/team spawn` grammar arms over stubbed services. A real-composition boot test mounts the Loader, the file settings provider, the preset roster, and the plugin: a settings write materializes a preset the roster lists, an edit regenerates it, and a foreign directory stays untouched. The upstream passthrough test pins the three fields reaching `startContinuable` and their absence by default.

## Consequences

A template save costs one schema-validated settings write plus a bounded file materialization; the persona section changes only when the template does, keeping materialized session prompts prefix-stable. Teammates spawned from templates diverge from the Lead's model route only when the template says so, and their persona and tool scoping persist across cold resume through the subagent descriptor. The client tool catalog and slug derivation duplicate host values — a drift the comment cross-reference mitigates and tests would surface. Per-teammate skill catalogs still join the Lead's preset; the persona-carried skills are standing text, not lazy loads, so very large skill sets cost prompt tokens on every teammate request.
