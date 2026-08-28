# @deepseek-ai/dsh-experimental-command-team

English | [中文](README.zh.md)

Human-facing `/team` slash command over the experimental Agent Teams domain: in-place inspection and control of the session's team without leaving the Lead view. Every mutation goes through `ctx.agentTeams`, whose package owns the durable events.

## Composition

```yaml
- id: command-team
  name: '@deepseek-ai/dsh-experimental-command-team'
```

Compose it beside the Agent Teams packages; the command appears once the `commands` registry is active. It needs no configuration.

## Grammar

`/team` or `/team status` renders the roster with live statuses and the non-deleted task board. `/team interrupt <name>` cancels the named teammate's current turn (Lead sessions only, inbox preserved). `/team message <name> <text>` queues one durable wakeup peer message and reports acceptance. `/team spawn <template-id> [as <name>]` starts a teammate from a preset agent template (Lead only; requires the `team-agents` plugin active): persona, tool scoping, bundled skills, and the per-teammate model derive from the template record through `spawnPlanFrom`. Any other input answers with the usage line. A session outside every team answers that it is not a member.

Command executions record ordinary `command/run`/`command/done` session events and render through the existing command surface; the browser plugin needs no matching client code.

## Model Experience

### What the model sees

Nothing new. The command dispatches without a model turn; a wakeup message later reaches its target as the Team domain's ordinary delivered peer message.

### Token effect

None from this package directly; a `/team message` delivery adds the sender framing plus message text to the target history, exactly as any Team peer message.

### KV cache effect

Peer delivery appends after the target's reusable history prefix, matching the Team mailbox contract.

## Known Limitations and Deferred Work

- **No task mutation verbs** — the board is read-only here; task lifecycle stays with the model-facing tools or a future extension.
- **Lead-sourced mail only** — `/team message` delivers as the Lead's peer message (source `team-message`), not a user-sourced follow-up; the user-identity path is navigating to the teammate Session.
- **Text-only messages** — the grammar accepts one text block; attachments and structured content are out of scope.
- **Spawn composes fresh teammates only** — the grammar fixes `context: 'fresh'` and `provider: 'spawn'`; fork-context templates stay deferred.
