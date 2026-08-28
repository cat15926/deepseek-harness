# @deepseek-ai/dsh-experimental-bundle-team

English | [中文](README.zh.md)

Installable Agent Teams bundle: one patch layer stacking the experimental Team domain, its model tools, the `/team` command, and the web console over `dsh-base` and `dsh-web-app`.

## Composition

Stack it as the last bundle of a profile:

```json
{
  "dsh": {
    "profile": {
      "bundles": [
        "@deepseek-ai/dsh-base",
        "@deepseek-ai/dsh-web-app",
        "@deepseek-ai/dsh-experimental-bundle-team"
      ]
    }
  }
}
```

The patch layer mounts `agent-team`, `tool-agent-team`, `command-team`, `team-agents`, and `client-ui-team` host-plane, disables `tool-subagent-report` (the Team mailbox owns peer delivery), and defaults the `team-lead` agent preset so the team tool names have exactly one definition per session. `team-agents` adds the preset-agent-template namespace: templates authored in the browser materialize into user-root presets and spawn as teammates through `/team spawn`. See `examples/web-team/setup-profile.sh` for a working profile, including the one `node_modules` link the web module registry resolves the console's `dsh.client` row through — a `--patch` overlay cannot deliver browser rows.

## Model Experience

### What the model sees

Nothing beyond the member packages: the bundle contributes composition rows only; the tools and policy come from `tool-agent-team`, the command from `command-team`.

### Token effect

None from this package directly; see the member package READMEs.

### KV cache effect

None from this package directly; the composition keeps the member packages' prefix-stable behavior.

## Known Limitations and Deferred Work

- **Workspace-profile delivery** — the console row resolves through a profile-local symlink in this repository checkout; an installed dsh needs the bundle published or the profile's own pnpm install before the row resolves.
- **No version pinning** — `workspace:*` member dependencies track the repository version; publishing would pin them per release.
