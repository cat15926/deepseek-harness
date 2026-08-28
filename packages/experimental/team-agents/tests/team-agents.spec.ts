import type { Context } from '@deepseek-ai/cordis'
import { describe, expect, it, vi } from 'vitest'
import { apply, inject } from '../src/index.ts'
import { apply as applyInvariant } from '../src/invariant.ts'
import { slugFromName, TEMPLATE_ID } from '../src/slug.ts'
import {
  TEAM_AGENTS_NS, TeamAgentsSettingsSchema, validateTeamAgents,
} from '../src/schema.ts'
import type { TeamAgentTemplate } from '../src/types.ts'

const template = (extra: Partial<TeamAgentTemplate> = {}): TeamAgentTemplate => ({
  name: 'Researcher',
  description: 'researches the task',
  personaPrompt: 'You research carefully.',
  ...extra,
})

describe('template slugs', () => {
  it('folds names to kebab-case ids and matches the id pattern', () => {
    expect(slugFromName('Code Reviewer')).toBe('code-reviewer')
    expect(slugFromName('  数学--评审  ')).toBe('')
    expect(slugFromName('A_B/C')).toBe('a-b-c')
    expect(slugFromName('---')).toBe('')
    expect(TEMPLATE_ID.test('code-reviewer2')).toBe(true)
    expect(TEMPLATE_ID.test('-bad')).toBe(false)
    expect(TEMPLATE_ID.test('Bad')).toBe(false)
    expect(TEMPLATE_ID.test('a--b')).toBe(false)
  })
})

describe('team-agents schema', () => {
  it('fills defaults for an empty section and per-template optionals', () => {
    const empty = TeamAgentsSettingsSchema({ templates: {} })
    expect(empty).toEqual({ templates: {} })
    const filled = TeamAgentsSettingsSchema({ templates: { r: template() } })
    expect(filled.templates.r?.skills).toEqual([])
    expect(filled.templates.r?.sessionUse).toBe(true)
  })
})

describe('validateTeamAgents', () => {
  it('accepts a well-formed section', () => {
    const section = {
      templates: {
        reviewer: template({
          tools: { deny: ['bash'] },
          skills: [{ name: 'review-checklist', content: 'read twice' }],
          model: { model: 'deepseek-chat' },
        }),
      },
    }
    let thrown = false
    try {
      validateTeamAgents(section)
    } catch {
      thrown = true
    }
    expect(thrown).toBe(false)
  })

  it('rejects id shape, length, and the lead reservation', () => {
    for (const id of ['Bad', '-x', 'a--b', 'lead', `a${'-b'.repeat(40)}`]) {
      expect(() => { validateTeamAgents({ templates: { [id]: template() } }) })
        .toThrow(/must be kebab-case/)
    }
  })

  it('rejects combined allow and deny lists, interpolation braces, and bad skill names', () => {
    expect(() => { validateTeamAgents({
      templates: { r: template({ tools: { allow: ['fs'], deny: ['bash'] } }) },
    }) }).toThrow('cannot set both tools.allow and tools.deny')
    expect(() => { validateTeamAgents({
      templates: { r: template({ personaPrompt: 'use {{model}} here' }) },
    }) }).toThrow('personaPrompt must not contain "{{"')
    expect(() => { validateTeamAgents({
      templates: { r: template({ skills: [{ name: 'Bad Name', content: 'x' }] }) },
    }) }).toThrow('skill "Bad Name" must be kebab-case')
    expect(() => { validateTeamAgents({
      templates: { r: template({ skills: [{ name: 'checklist', content: 'see {{x}}' }] }) },
    }) }).toThrow('skill "checklist" content must not contain "{{"')
  })
})

describe('plugin registration', () => {
  it('registers the namespace with its schema and validator on the settings service', () => {
    const register = vi.fn()
    const scope = {
      get: () => ({ templates: {} }),
      watch: () => () => {},
    }
    const ctx = {
      settings: { register },
      get: (name: string) => (name === 'settings' ? { register } : undefined),
      logger: { warn: () => {}, error: () => {} },
    } as unknown as Context
    register.mockReturnValue(scope)
    apply(ctx)
    expect(register).toHaveBeenCalledTimes(1)
    const [ns, schema, options] = register.mock.calls[0] as [
      typeof TEAM_AGENTS_NS,
      typeof TeamAgentsSettingsSchema,
      { validate: typeof validateTeamAgents },
    ]
    expect(String(ns)).toBe('team-agents')
    expect(schema).toBe(TeamAgentsSettingsSchema)
    expect(options.validate).toBe(validateTeamAgents)
    expect(inject).toEqual(['settings'])
  })

  it('registers invariant ownership', async () => {
    const registered: string[] = []
    const ctx = {
      invariants: { register: (pkg: string) => { registered.push(pkg); return () => {} } },
    } as unknown as Context
    await applyInvariant(ctx)
    expect(registered).toEqual(['@deepseek-ai/dsh-experimental-team-agents'])
  })
})
