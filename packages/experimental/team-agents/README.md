# @deepseek-ai/dsh-experimental-team-agents

English | [中文](README.zh.md)

Preset agent templates: one `team-agents` settings namespace holding persona, tool scoping, bundled skills, and an optional per-teammate model, kept synchronized into user-root presets. This package owns the domain values and derivations; the web authoring surface lives in `dsh-experimental-client-ui-team` and the human spawn command in `dsh-experimental-command-team`.

## Composition

```yaml
- id: team-agents
  name: '@deepseek-ai/dsh-experimental-team-agents'
```

Mount it beside the Agent Teams packages and a settings provider; the namespace registers at apply time and requires no configuration.

## Records and derivation

Each template record carries `name`, `description`, `personaPrompt`, optional `tools` (`allow` XOR `deny`), `skills` documents, an optional `model` route (each field falls back to the Lead's route), a `basePreset` derivation source (default `standard`), a verbatim `spawnPrompt`, and `sessionUse` (default true). The `validate` hook rejects reserved or malformed ids, combined tool lists, and `{{` in persona or skill text (the persona section interpolates strictly).

`spawnPlanFrom` derives the complete `SpawnTeammateRequest` inputs: the persona folds every skill document into the standing persona section — skills survive context compaction there, unlike a first message — the prompt is the template's verbatim spawn prompt or a fixed deterministic briefing, and `tools`/`model` pass through to the per-teammate seam.

## Materialization

Every committed settings change re-syncs each `sessionUse` template into the writable preset root as `<id>/`: the base composition transformed row-by-row (persona row replaced; denied tool rows disabled, with `!!js` platform expressions collapsed to literal `true`; the skill directory wired through `customSkillDirs`), `preset.yml` display metadata, bundled skill documents under `skills/`, and a `.team-agent.json` marker. A foreign directory (no marker of ours) is warned about and skipped; deletion never removes materialized presets — the presets page owns that.

## Model Experience

### What the model sees

Nothing from this package. The materialized preset's persona section reaches sessions through the ordinary preset seam, and template-spawned teammates see their persona through the per-teammate subagent seam owned by `agent-team`.

### Token effect

None directly. A materialized session preset carries the persona text as its standing section; a spawned teammate carries persona plus skill documents in the same section.

### KV cache effect

Prefix-stable: the persona section changes only when the template changes, and materialization writes a complete composition on each sync.

## Known Limitations and Deferred Work

- **Per-teammate skill catalog joins the Lead's preset** — bundled skills ride the persona text rather than a per-child skill layer; `tools.deny: ['skill']` hides the skill tool entirely. A per-child preset join needs a stable-package change and stays deferred.
- **Client tool catalog is a mirrored list** — the browser form's tool names duplicate the host catalog; both lists change together by comment cross-reference.
- **Whole-record template writes** — the client settings scope fences per-field writes; template saves write the full `templates` record under one revision fence.
- **Materialization is watch-driven and last-write-wins** — concurrent host processes over one settings document rely on the settings provider's write lock; there is no template-level merge.
