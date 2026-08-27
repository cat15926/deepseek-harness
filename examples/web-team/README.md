# web-team

English | [中文](README.zh.md)

Runnable delivery for the Agent Teams console: a `team` dsh profile stacking `dsh-experimental-bundle-team` over the shipped base and web-app bundles. The overlay approach does not reach the browser module registry (only bundle-layer rows enter `window.__DSH_BOOT__`), so the bundle is the delivery form.

## Run

```sh
sh examples/web-team/setup-profile.sh          # creates the team profile (default DSH_HOME)
dsh --profile team web
```

The setup script writes `$DSH_HOME/profiles/team/` with the three-bundle manifest and one `node_modules` symlink the web module registry resolves the console's `dsh.client` row through. Ask the Lead to create a team and split work ("create an Agent Team with two teammates and split this feature"), then watch the member, task, and message cards interleave with the Lead's turns; reload reassembles them from the session log.

## Composition

The bundle patch layer (`packages/experimental/bundle-team/cordis.patch.yml`) mounts the Team domain and tools host-plane, adds the `/team` command and the console renderers, disables the host-plane report channel, and defaults the `team-lead` preset so the Lead and every teammate see exactly one definition of the team tool names.
