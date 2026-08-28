# experimental/ — private experimental packages

English | [中文](README.zh.md)

This group contains prototypes and internal-only Cordis plugins that use the repository's real runtime without joining an official release. Its packages are private, carry no stability or support promise, and retain the same engineering, security, documentation, lifecycle, testing, and snapshot requirements as release packages.

| Package | Role | ctx key |
|---|---|---|
| `agent-team/` | Implicit-root Agent Teams roster, durable peer mailbox, shared task DAG, and runtime coordination | `ctx.agentTeams` |
| `tool-agent-team/` | Scoped model-facing Agent Teams tools and collaboration guidance | — |
| `client-ui-team/` | Browser console for the Team events: roster, task-board, mailbox Conversation Nodes, one aggregated dock, and the template authoring/spawn UI | — |
| `command-team/` | Human-facing `/team` command for in-place team inspection, control, and template spawn | — |
| `team-agents/` | Preset agent templates: settings namespace, derivations, and user-root preset materialization | — |
| `bundle-team/` | Installable patch layer stacking the Team packages over dsh-base/dsh-web-app | — |

The [subtree rules](AGENTS.md) define dependency isolation, release exclusion, and promotion.
