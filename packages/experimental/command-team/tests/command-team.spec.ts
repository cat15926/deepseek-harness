import type { Context } from '@deepseek-ai/cordis'
import type { CommandDefinition, CommandInvocation, CommandResult } from '@deepseek-ai/dsh-commands'
import { TeamError } from '@deepseek-ai/dsh-experimental-agent-team'
import type { TeamMemberView, TeamTaskView } from '@deepseek-ai/dsh-experimental-agent-team'
import type { TeamAgentTemplate } from '@deepseek-ai/dsh-experimental-team-agents'
import { describe, expect, it } from 'vitest'
import { apply } from '../src/index.ts'

const USAGE = 'Usage: /team [status | interrupt <name> | message <name> <text> | spawn <template-id> [as <name>]]'

const reviewerTemplate = (): TeamAgentTemplate => ({
  name: 'Code Reviewer',
  description: 'reviews code changes',
  personaPrompt: 'You are a meticulous reviewer.',
  tools: { deny: ['bash'] },
  skills: [{ name: 'checklist', content: 'read twice' }],
  model: { model: 'deepseek-chat' },
})

/** Shape of the spawn request the tests observe. */
interface ObservedSpawn {
  name: string
  description: string
  prompt: { type: string; text: string }[]
  persona: string
  context: string
  provider: string
  toolFilter?: { deny: string[] }
  agentOptions?: { model: string }
}

class TeamDouble {
  role: 'lead' | 'teammate' = 'lead'
  member = false
  readonly interrupted: string[] = []
  readonly sent: { target: string; text: string; delivery: string }[] = []
  readonly spawned: ObservedSpawn[] = []
  failWith: TeamError | undefined
  members: TeamMemberView[] = []
  tasks: TeamTaskView[] = []
  templates: Record<string, TeamAgentTemplate> | undefined = undefined

  tryMembership(): { role: 'lead' | 'teammate'; name: string } | undefined {
    return this.member ? { role: this.role, name: 'root' } : undefined
  }
  listMembers(): TeamMemberView[] { return this.members }
  listTasks(): TeamTaskView[] { return this.tasks }
  interrupt(_agent: unknown, target: string): { previousStatus: 'running' | 'idle' | 'inactive' } {
    this.interrupted.push(target)
    return { previousStatus: 'running' }
  }
  async sendMessage(_agent: unknown, request: {
    target: string
    content: { type: 'text'; text: string }[]
    delivery: string
  }) {
    if (this.failWith !== undefined) throw this.failWith
    this.sent.push({
      target: request.target,
      text: request.content[0]?.text ?? '',
      delivery: request.delivery,
    })
    return { messageId: 'msg-1' as never, status: 'accepted' as const }
  }
  async spawnTeammate(_agent: unknown, request: ObservedSpawn) {
    if (this.failWith !== undefined) throw this.failWith
    this.spawned.push(request)
    return { member: { name: request.name, status: 'active' as const } }
  }
}

function invocationOf(rawInput: string): CommandInvocation {
  return {
    commandId: 'c-1' as never,
    rawInput,
    attachments: [],
    agent: {} as never,
  } as unknown as CommandInvocation
}

/**
 * Register the plugin against one team double and run one command line.
 * @param rawInput - text after the command name.
 * @param team - double standing in for `ctx.agentTeams`; its `templates`
 * field doubles as the settings namespace value when set.
 * @returns the handler's settled result.
 */
async function run(rawInput: string, team = new TeamDouble()): Promise<CommandResult> {
  const definitions: CommandDefinition[] = []
  const ctx = {
    commands: {
      register: (definition: CommandDefinition) => {
        definitions.push(definition)
        return () => {
          const index = definitions.indexOf(definition)
          if (index >= 0) definitions.splice(index, 1)
        }
      },
    },
    agentTeams: team,
    settings: {
      get: (_ns: unknown): unknown =>
        team.templates === undefined ? undefined : { templates: team.templates },
    },
  } as unknown as Context
  apply(ctx)
  const definition = definitions[0]
  if (definition === undefined) throw new Error('/team was not registered')
  return await definition.handler(invocationOf(rawInput))
}

const memberRow = (
  name: string,
  status: TeamMemberView['status'],
  diagnostics: string[] = [],
): TeamMemberView =>
  ({ id: 'm-1' as never, name, role: 'teammate', status, diagnostics })

describe('/team command', () => {
  it('registers one command named team', () => {
    const definitions: CommandDefinition[] = []
    const ctx = {
      commands: {
        register: (definition: CommandDefinition) => {
          definitions.push(definition)
          return () => {}
        },
      },
      agentTeams: new TeamDouble(),
    } as unknown as Context
    apply(ctx)
    expect(definitions).toHaveLength(1)
    expect(definitions[0]?.name).toBe('team')
  })

  it('rejects a session outside any team', async () => {
    const result = await run('status')
    expect(result).toEqual({
      kind: 'error',
      text: `This session is not an Agent Team member. ${USAGE}`,
    })
  })

  it('renders roster and tasks for status', async () => {
    const team = new TeamDouble()
    team.member = true
    team.members = [
      memberRow('researcher', 'running', ['slow']),
      { id: 'm-2' as never, name: 'root', role: 'lead', status: 'idle', diagnostics: [] },
    ]
    team.tasks = [{
      id: 'task-1' as never, revision: 2, subject: 'Research', description: '',
      status: 'in_progress', blockedBy: ['task-0' as never], writeScopes: [],
      ownerName: 'researcher', ready: false, writeScopeWarnings: [],
    }]
    const result = await run('', team)
    expect(result.kind).toBe('success')
    expect(result.text).toContain('researcher: running (slow)')
    expect(result.text).toContain('root: idle')
    expect(result.text).toContain('task-1 [in_progress] Research — researcher (r2) blocked by task-0')
    expect(result.text).toContain(USAGE)
  })

  it('renders an empty task board as none', async () => {
    const team = new TeamDouble()
    team.member = true
    team.members = [{ id: 'm-2' as never, name: 'root', role: 'lead', status: 'idle', diagnostics: [] }]
    const result = await run('status', team)
    expect(result.kind).toBe('success')
    expect(result.text).toContain('Tasks: none')
  })

  it('interrupts a teammate as the lead and reports the previous status', async () => {
    const team = new TeamDouble()
    team.member = true
    const result = await run('interrupt  researcher ', team)
    expect(result).toEqual({ kind: 'success', text: 'Interrupted researcher (was running).' })
    expect(team.interrupted).toEqual(['researcher'])
  })

  it('rejects interrupt from a teammate scope and a missing name', async () => {
    const team = new TeamDouble()
    team.member = true
    team.role = 'teammate'
    expect(await run('interrupt researcher', team)).toEqual({
      kind: 'error',
      text: 'Only the Team Lead may interrupt a teammate.',
    })
    expect(await run('interrupt', team)).toEqual({
      kind: 'error',
      text: `Interrupt needs a teammate name.\n${USAGE}`,
    })
  })

  it('sends one wakeup peer message and reports acceptance', async () => {
    const team = new TeamDouble()
    team.member = true
    const result = await run('message researcher please continue', team)
    expect(result).toEqual({ kind: 'success', text: 'Message msg-1 to researcher: accepted.' })
    expect(team.sent).toEqual([{ target: 'researcher', text: 'please continue', delivery: 'wakeup' }])
  })

  it('rejects malformed message input and unknown verbs', async () => {
    const team = new TeamDouble()
    team.member = true
    expect(await run('message', team)).toEqual({
      kind: 'error',
      text: `Message needs a teammate name and text.\n${USAGE}`,
    })
    expect(await run('message researcher', team)).toEqual({
      kind: 'error',
      text: `Message needs a teammate name and text.\n${USAGE}`,
    })
    expect(await run('explode', team)).toEqual({ kind: 'error', text: USAGE })
  })

  it('surfaces TeamError failures as command errors', async () => {
    const team = new TeamDouble()
    team.member = true
    team.failWith = new TeamError('TEAM_UNKNOWN', 'boom')
    const result = await run('message researcher hello', team)
    expect(result.kind).toBe('error')
    expect(result.text).toContain('Team command failed')
  })

  it('spawns a teammate from a template with the full derived plan', async () => {
    const team = new TeamDouble()
    team.member = true
    team.templates = { 'code-reviewer': reviewerTemplate() }
    const result = await run('spawn code-reviewer', team)
    expect(result).toEqual({
      kind: 'success',
      text: 'Spawned code-reviewer from template code-reviewer (active).',
    })
    expect(team.spawned[0]).toMatchObject({
      name: 'code-reviewer',
      description: 'reviews code changes',
      context: 'fresh',
      provider: 'spawn',
      toolFilter: { deny: ['bash'] },
      agentOptions: { model: 'deepseek-chat' },
    })
    expect(team.spawned[0]?.persona).toContain('## Skill: checklist')
    expect(team.spawned[0]?.prompt[0]?.text)
      .toContain('You are joining the team as code-reviewer.')
  })

  it('honors an as-name override on template spawn', async () => {
    const team = new TeamDouble()
    team.member = true
    team.templates = { 'code-reviewer': reviewerTemplate() }
    const result = await run('spawn code-reviewer as reviewer-2', team)
    expect(result.kind).toBe('success')
    expect(team.spawned[0]).toMatchObject({ name: 'reviewer-2' })
  })

  it('rejects malformed spawn input', async () => {
    const team = new TeamDouble()
    team.member = true
    team.templates = {}
    for (const input of ['spawn', 'spawn code-reviewer extra-words']) {
      expect(await run(input, team)).toEqual({
        kind: 'error',
        text: `Spawn needs a template id and optional "as <name>".\n${USAGE}`,
      })
    }
  })

  it('rejects spawn without the templates plugin or with an unknown template id', async () => {
    const team = new TeamDouble()
    team.member = true
    expect(await run('spawn code-reviewer', team)).toEqual({
      kind: 'error',
      text: 'The team agent templates plugin is not active in this deployment.',
    })
    team.templates = {}
    expect(await run('spawn code-reviewer', team)).toEqual({
      kind: 'error',
      text: 'No template "code-reviewer".',
    })
    team.templates = { 'code-reviewer': reviewerTemplate() }
    const missing = await run('spawn other', team)
    expect(missing).toMatchObject({ kind: 'error' })
    expect(missing.text).toContain('Available: code-reviewer.')
  })

  it('rejects spawn from a teammate scope', async () => {
    const team = new TeamDouble()
    team.member = true
    team.role = 'teammate'
    team.templates = { 'code-reviewer': reviewerTemplate() }
    expect(await run('spawn code-reviewer', team)).toEqual({
      kind: 'error',
      text: 'Only the Team Lead may spawn a teammate.',
    })
  })
})
