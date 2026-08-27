# Agent Note: Agent Teams web console over per-entity Conversation Nodes

Status: implemented

English | [中文](2026-08-27-agent-teams-web-console.zh.md)

## Problem

The experimental Agent Teams domain persists a complete team history in the Lead Session log, but the web client renders none of it: the roster, task board, and mailbox are invisible outside raw tool cards, and the only control path is navigating each teammate session. The [Agent Teams Agent Note](2026-08-05-agent-teams.md) explicitly deferred web controls.

A console cannot be one whole-team Conversation Context: the Team domain has no `team/started`-style unique start event, every `team/*` event belongs to one member, task, or message, and the assembler rejects a second start for the same `(kind, id)`. In-place control also needs a path that does not modify `packages/host/apiproxy` or `packages/api/remotes`, keeping the fork mergeable with upstream.

## Decision

The console is two new experimental packages plus one installable bundle, with zero source changes to the upstream Team packages.

`dsh-experimental-client-ui-team` declares one Conversation Definition per durable entity family: `team-member` starts on the provisioning snapshot, `team-task` on revision one, and `team-message` on the queued snapshot, each keyed by its stable entity id with whole-snapshot replace folds. Three keyed Chat renderers present one card per entity, and the `conversation.input.dock` strip derives its aggregate from the assembled Chat store rather than scanning the event window. Member-card actions navigate through the existing sessions surface and dispatch `/team interrupt` through the injected `remote.commands` face.

`dsh-experimental-command-team` registers the `/team` human command over `ctx.agentTeams`: status renders the live roster and board, interrupt delegates to the Lead-only interrupt path, and message queues one wakeup peer message as the Lead. Command lifecycle renders through the existing command surface, so the client needs no matching code.

The `team-lead` agent preset (a copy of `standard` with the two legacy subagent control rows disabled) plus the bundle's `default: team-lead` resolve the tool-name collision the [headless Team recipe](../../../../examples/headless-agent/team.cordis.snapshot.yml) handles by disabling rows: on web the legacy rows live in the preset plane, and the app-level preset-root injection replaces configured `roots`, so a derived preset and a `default` override are the composition-correct fix.

Delivery is `dsh-experimental-bundle-team`: a `dsh.bundle` patch layer stacking the four packages over `dsh-base`/`dsh-web-app`, stacked as the last bundle of a `team` profile. A `--patch` overlay proved insufficient — the web module registry builds `window.__DSH_BOOT__` from bundle-layer rows and resolves each `dsh.client` package from the profile's config anchor, so overlay rows never reach the browser; the profile carries one `node_modules` symlink (`examples/web-team/setup-profile.sh`) for the console row while the healed in-box fallback covers the rest.

## Alternatives considered

**One whole-team Context keyed by the root Session id.** Rejected: there is no durable team-start event, and minting a synthetic start from the first-seen event breaks the update-only-tail contract when history pages in out of order.

**A projection unit plus mux frames for the board.** Deferred: projections fit derived per-session state (todos, plan), but the console needs per-entity cards interleaved with turns, which is exactly the Conversation Node contract; the dock reads the assembled store instead of adding a parallel channel.

**Extending apiproxy with a team namespace.** Rejected: it edits upstream host packages the fork must keep mergeable, and `/team` over the composed command registry plus the existing sessions remotes already cover open, interrupt, and dispatch.

**Rendering the console only as a dock panel.** Rejected as the sole surface: inline cards anchor each entity to its durable position in the Lead transcript and survive reload by replay; the dock is the aggregate summary, not the record.

## Testing

Package suites pin the Definition state machines (complete-window assembly, update-only tails pending until prepend, live-append equivalence with full replay, defensive start/update calls, keyed stability), every card branch at per-file 100% coverage, dock derivation and live-status joins, the command grammar and authority arms over a registry double, and plugin registration plus HMR disposal. A committed fixture — a real Lead log harvested from the keyless headless Team composition with its deterministic fixture LLM — replays through the three Definitions in a client-plane spec, pinning the assembled console projection without a subprocess. The overlay boots through `dsh web --dump-config --patch` and `verify-cordis-config` covers its bare plugin names.

## Consequences

The console renders only what the loaded history window contains; entities whose start event falls outside the window stay pending until `loadOlder()` reaches them, recorded as a package limitation. Message cards show raw target Session ids because the durable events carry ids, not names; the dock joins names from the live session list. The Interrupt action and `/team` require the command package in the composition. Workspace-profile delivery resolves the console row through a profile-local symlink; an installed (non-workspace) `dsh` needs the bundle published or a profile-local pnpm install first — publishing is the promotion path.
