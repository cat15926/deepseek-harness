#!/bin/sh
# Create the `team` dsh profile stacking the experimental Agent Teams bundle.
# Usage: sh examples/web-team/setup-profile.sh [DSH_HOME]
# Afterwards: ${DSH_HOME:-~/.dsh} is ready for `dsh --profile team web`.
set -eu

repo_root=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
dsh_home=${1:-${DSH_HOME:-$HOME/.dsh}}
profile_dir="$dsh_home/profiles/team"

mkdir -p "$profile_dir/node_modules/@deepseek-ai"

cat > "$profile_dir/package.json" <<'EOF'
{
  "name": "dsh-profile-team",
  "private": true,
  "dependencies": {},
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
EOF

cat > "$profile_dir/cordis.patch.yml" <<'EOF'
[]
EOF

# The web module registry resolves each dsh.client row from the profile's
# config anchor; link the console package (workspace realpath carries its own
# dependencies) next to the healed in-box fallback.
ln -sf "$repo_root/packages/experimental/client-ui-team" \
  "$profile_dir/node_modules/@deepseek-ai/dsh-experimental-client-ui-team"

echo "team profile ready: DSH_HOME=$dsh_home dsh --profile team web"
