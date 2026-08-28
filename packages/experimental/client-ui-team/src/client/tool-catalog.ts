/** Client-local tool catalog for template form chips. */

/**
 * The template-selectable tool names, mirroring the host catalog in
 * `dsh-experimental-team-agents` `tool-rows.ts`. Client plugins cannot
 * value-import host packages, so the pickable names live here too; the host
 * mapping owns semantics and both lists change together.
 */
export const TOOL_NAMES: readonly string[] = [
  'bash',
  'fs',
  'fs_search',
  'jobs',
  'skill',
  'goal',
  'todo',
  'web_search',
  'ask_user',
  'subagent',
  'workflow',
]
