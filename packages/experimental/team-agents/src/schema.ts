/** The `team-agents` settings namespace: schema and cross-field validation. */

import z from '@deepseek-ai/schemastery'
import { settingsNamespace } from '@deepseek-ai/dsh-settings'
import { TEMPLATE_ID } from './slug.ts'
import type { TeamAgentsSettings } from './types.ts'

/** Namespace this plugin owns in the user-settings seam. */
export const TEAM_AGENTS_NS = settingsNamespace('team-agents')

const SKILL_SCHEMA = z.object({
  name: z.string().required(),
  content: z.string().required(),
})

const TEMPLATE_SCHEMA = z.object({
  name: z.string().required(),
  description: z.string().required(),
  personaPrompt: z.string().required(),
  tools: z.object({
    allow: z.array(z.string()),
    deny: z.array(z.string()),
  }),
  skills: z.array(SKILL_SCHEMA).default([]),
  model: z.object({
    provider: z.string(),
    model: z.string(),
  }),
  basePreset: z.string(),
  spawnPrompt: z.string(),
  sessionUse: z.boolean().default(true),
  publishedPresetId: z.string(),
})

/** Declared schema of the `team-agents` namespace. */
export const TeamAgentsSettingsSchema: z<TeamAgentsSettings> = z.object({
  templates: z.dict(TEMPLATE_SCHEMA).default({}),
})

/**
 * Reject constraints the schema cannot express: id shape and the `lead`
 * reservation, allow/deny exclusivity, persona strict-interpolation safety,
 * and skill name slugs.
 * @param value - schema-valid resolved section.
 * @throws Error naming the first violated constraint.
 */
export function validateTeamAgents(value: TeamAgentsSettings): void {
  for (const [id, template] of Object.entries(value.templates)) {
    if (!TEMPLATE_ID.test(id) || id.length > 64 || id === 'lead') {
      throw new Error(`template id "${id}" must be kebab-case, at most 64 characters, and not "lead"`)
    }
    if (template.tools !== undefined) {
      const allow = template.tools.allow?.length ?? 0
      const deny = template.tools.deny?.length ?? 0
      if (allow > 0 && deny > 0) {
        throw new Error(`template "${id}" cannot set both tools.allow and tools.deny`)
      }
    }
    if (template.personaPrompt.includes('{{')) {
      throw new Error(`template "${id}" personaPrompt must not contain "{{": the persona section interpolates strictly`)
    }
    for (const skill of template.skills ?? []) {
      if (!TEMPLATE_ID.test(skill.name)) {
        throw new Error(`template "${id}" skill "${skill.name}" must be kebab-case`)
      }
      if (skill.content.includes('{{')) {
        throw new Error(`template "${id}" skill "${skill.name}" content must not contain "{{"`)
      }
    }
  }
}
