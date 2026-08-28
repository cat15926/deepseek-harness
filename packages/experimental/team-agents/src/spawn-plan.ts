/** Assembling team spawn inputs from one template. */

import type { ContentBlock } from '@deepseek-ai/dsh-llm'
import type { TeamAgentTemplate, SpawnPlan } from './types.ts'

/**
 * Render the standing persona section: the template persona plus every
 * bundled skill document under its own heading. Skills live in the persona,
 * not the first message, so they survive context compaction.
 * @param template - source template record.
 * @returns the full persona text.
 */
export function personaOf(template: TeamAgentTemplate): string {
  const skills = template.skills ?? []
  if (skills.length === 0) return template.personaPrompt
  const sections = skills.map(skill => `## Skill: ${skill.name}\n\n${skill.content}`)
  return `${template.personaPrompt}\n\n${sections.join('\n\n')}`
}

/**
 * Render the teammate's first user message: the template's verbatim
 * spawnPrompt when present, otherwise a fixed deterministic briefing.
 * @param template - source template record.
 * @param name - resolved teammate name.
 * @returns the first-message content blocks.
 */
export function promptOf(template: TeamAgentTemplate, name: string): ContentBlock[] {
  const text = template.spawnPrompt !== undefined && template.spawnPrompt !== ''
    ? template.spawnPrompt
    : `You are joining the team as ${name}. ${template.description} Read your standing instructions and wait for the Lead's coordination.`
  return [{ type: 'text', text }]
}

/**
 * Derive the complete spawn inputs from one template.
 * @param template - source template record.
 * @param id - template id; the default teammate name.
 * @param overrideName - optional `as` name from the dispatching command.
 * @returns the assembled spawn plan.
 */
export function spawnPlanFrom(
  template: TeamAgentTemplate,
  id: string,
  overrideName?: string,
): SpawnPlan {
  const name = overrideName ?? id
  const model = template.model
  return {
    name,
    description: template.description,
    prompt: promptOf(template, name),
    persona: personaOf(template),
    ...template.tools === undefined ? {} : { toolFilter: template.tools },
    ...model !== undefined && (model.provider !== undefined || model.model !== undefined)
      ? { agentOptions: model }
      : {},
  }
}
