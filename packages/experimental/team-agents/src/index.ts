/**
 * Preset agent templates: the `team-agents` settings namespace plus the pure
 * derivations consumers share, kept synchronized into user-root presets.
 * @module @deepseek-ai/dsh-experimental-team-agents
 */

import type { Context } from '@deepseek-ai/cordis'
import { writableRoot } from '@deepseek-ai/dsh-agent-presets'
import { join } from 'node:path'
import { collisionOf, materializeTemplate, readMarker } from './materialize.ts'
import {
  TEAM_AGENTS_NS, TeamAgentsSettingsSchema, validateTeamAgents,
} from './schema.ts'
import type { TeamAgentsSettings } from './types.ts'

export { slugFromName, TEMPLATE_ID } from './slug.ts'
export { TEAM_AGENTS_NS, TeamAgentsSettingsSchema, validateTeamAgents } from './schema.ts'
export { personaOf, promptOf, spawnPlanFrom } from './spawn-plan.ts'
export { rowsForFilter, TOOL_CATALOG } from './tool-rows.ts'
export type { ToolCatalogEntry, RowFilterPlan } from './tool-rows.ts'
export {
  addSkillDir, disableRows, personaRowLines, replacePersonaRow, rowBlocks,
} from './transform.ts'
export type { RowBlock } from './transform.ts'
export {
  collisionOf, composeComposition, MATERIALIZE_MARKER, materializeTemplate, readMarker,
} from './materialize.ts'
export type { CollisionKind } from './materialize.ts'
export type {
  TeamAgentsSettings, TeamAgentTemplate, TemplateModel, TemplateSkill, TemplateToolFilter,
} from './types.ts'
export type { SpawnPlan } from './types.ts'

export const name = 'experimental-team-agents'
export const inject = ['settings']

/**
 * Materialize every session-use template into the writable preset root.
 * A foreign directory (no marker of ours) is warned about and skipped; a
 * missing base preset skips the template rather than failing the loop.
 * The preset roster is read through `ctx.get` (global store) per run: the
 * property proxy is topology-sensitive, while this plugin owns no
 * hard dependency on the roster's activation order.
 * @param ctx - plugin context.
 * @param value - current resolved namespace value.
 */
async function syncPresets(ctx: Context, value: TeamAgentsSettings): Promise<void> {
  const presets = ctx.get('agentPresets') as {
    roots: readonly { path: string; trust: 'system' | 'user' }[]
    read(id: string): Promise<string>
  } | undefined
  if (presets === undefined) {
    ctx.logger.warn('team-agents: the preset roster is not active; templates did not materialize')
    return
  }
  const root = writableRoot(presets.roots)
  for (const [id, template] of Object.entries(value.templates)) {
    if (template.sessionUse === false) continue
    const dir = join(root, id)
    if (collisionOf(readMarker(dir)) === 'foreign') {
      ctx.logger.warn(`team-agents: preset directory "${id}" exists and is not ours; skipped`)
      continue
    }
    try {
      const base = await presets.read(template.basePreset ?? 'standard')
      await materializeTemplate(template, id, base, dir)
    } catch (error) {
      ctx.logger.warn(`team-agents: template "${id}" did not materialize: ${String(error)}`)
    }
  }
}

/** Register the `team-agents` settings namespace and keep its presets synced. */
export function apply(ctx: Context): void {
  const provider = ctx.get('settings')
  if (provider === undefined) {
    throw new Error('experimental-team-agents: no settings provider is active')
  }
  const scope = provider.register(TEAM_AGENTS_NS, TeamAgentsSettingsSchema, {
    validate: validateTeamAgents,
  })
  const synchronize = (value: TeamAgentsSettings): void => {
    void syncPresets(ctx, value).catch((error: unknown) => { ctx.logger.error(error) })
  }
  synchronize(scope.get())
  scope.watch((next) => { synchronize(next) })
}
