# @deepseek-ai/dsh-experimental-client-ui-team

English | [中文](README.zh.md)

Durable Agent Teams console for dsh web: roster cards, a task board, a mailbox timeline, and one aggregated dock, assembled browser-side from the Lead Session's `team/*` events. This package contributes Conversation Definitions and renderers only; the Host `agent-team` package owns the events and every mutation path.

## Composition

```yaml
- id: client-ui-team
  name: '@deepseek-ai/dsh-experimental-client-ui-team'
```

Compose it beside `dsh-experimental-agent-team` and `dsh-experimental-tool-agent-team` (see `examples/web-team/cordis.yml`). The plugin needs no configuration.

## Definitions and surfaces

Three Conversation Definitions fold the durable Team event families by stable entity identity: `team-member` keys on the member Session id with the provisioning snapshot as its start, `team-task` keys on the Team-local task id with revision one as its start, and `team-message` keys on the message id with the queued snapshot as its start and the delivered acknowledgement as its update. Whole-snapshot events make each fold a replace-by-id projection.

The keyed Chat renderers show one card per entity: a member card with phase, provider, context, and failure reason; a task card with status, owner, revision, blockers, and write scopes; a message card with sender, target, delivery mode, text, and delivery state. The member card also carries Open (navigate to the teammate Session) and Interrupt (dispatch `/team interrupt <name>` through the composed command package) actions.

The `conversation.input.dock` strip aggregates every assembled node: collapsed counts of members by phase, tasks by status, and queued-undelivered mail; expanded roster with live running status joined from the session list, a per-status board summary, and the pending-mail list. It renders nothing until the first Team node exists.

## Model Experience

### What the model sees

Nothing. All surfaces are browser-side renderings of durable events the Host packages already own; the plugin adds no prompt section, tool, or session event.

### Token effect

None.

### KV cache effect

None.

## Known Limitations and Deferred Work

- **No whole-team aggregate Context** — there is no `team/started`-style durable event, so per-entity Contexts are the only legal assembler decomposition; the dock derives its aggregate from the assembled Chat store instead.
- **History-window truncation** — an update-only tail stays pending until `loadOlder()` supplies the entity's start event; entities whose start falls outside the loaded window do not render.
- **No teammate-name join in message cards** — `team/message/*` events carry target Session ids, not names; the dock joins live rows through the session list, the inline card shows the raw id.
- **Actions assume the command package** — the Interrupt action dispatches `/team interrupt`; compose `dsh-experimental-command-team` or the line answers "unknown command".
