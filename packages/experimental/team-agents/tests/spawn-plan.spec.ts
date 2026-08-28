import { describe, expect, it } from 'vitest'
import { personaOf, promptOf, spawnPlanFrom } from '../src/spawn-plan.ts'
import type { TeamAgentTemplate } from '../src/types.ts'

const template = (extra: Partial<TeamAgentTemplate> = {}): TeamAgentTemplate => ({
  name: 'Code Reviewer',
  description: 'reviews code changes',
  personaPrompt: 'You are a meticulous reviewer.',
  ...extra,
})

describe('spawn plan', () => {
  it('folds skills into the persona as standing sections', () => {
    const persona = personaOf(template({
      skills: [
        { name: 'checklist', content: 'read twice' },
        { name: 'tone', content: 'be kind' },
      ],
    }))
    expect(persona).toBe(
      'You are a meticulous reviewer.\n\n'
      + '## Skill: checklist\n\nread twice\n\n'
      + '## Skill: tone\n\nbe kind',
    )
    expect(personaOf(template())).toBe('You are a meticulous reviewer.')
  })

  it('uses the verbatim spawn prompt or the fixed briefing', () => {
    expect(promptOf(template({ spawnPrompt: 'Begin the audit now.' }), 'reviewer'))
      .toEqual([{ type: 'text', text: 'Begin the audit now.' }])
    expect(promptOf(template({ spawnPrompt: '' }), 'reviewer')).toEqual([{
      type: 'text',
      text: 'You are joining the team as reviewer. reviews code changes Read your standing instructions and wait for the Lead\'s coordination.',
    }])
    expect(promptOf(template(), 'reviewer')).toEqual(promptOf(template({ spawnPrompt: '' }), 'reviewer'))
  })

  it('assembles the full plan with name override and model route', () => {
    const plan = spawnPlanFrom(template({
      tools: { deny: ['bash'] },
      skills: [{ name: 'checklist', content: 'read twice' }],
      model: { model: 'deepseek-chat' },
    }), 'code-reviewer', 'reviewer-2')
    expect(plan.name).toBe('reviewer-2')
    expect(plan.description).toBe('reviews code changes')
    expect(plan.persona).toContain('## Skill: checklist')
    expect(plan.toolFilter).toEqual({ deny: ['bash'] })
    expect(plan.agentOptions).toEqual({ model: 'deepseek-chat' })
    expect(plan.prompt).toEqual([{
      type: 'text',
      text: 'You are joining the team as reviewer-2. reviews code changes Read your standing instructions and wait for the Lead\'s coordination.',
    }])
  })

  it('omits toolFilter and agentOptions when the template carries none', () => {
    const plan = spawnPlanFrom(template(), 'plain')
    expect(plan).not.toHaveProperty('toolFilter')
    expect(plan).not.toHaveProperty('agentOptions')
    expect(plan.name).toBe('plain')
  })

  it('omits agentOptions for an empty model object', () => {
    const plan = spawnPlanFrom(template({ model: {} }), 'plain')
    expect(plan).not.toHaveProperty('agentOptions')
  })
})
