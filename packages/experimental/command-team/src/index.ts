/**
 * Human-facing `/team` command over the experimental Agent Teams domain.
 * @module @deepseek-ai/dsh-experimental-command-team
 */

import type { Context } from '@deepseek-ai/cordis'
import type { CommandInvocation, CommandResult } from '@deepseek-ai/dsh-commands'
import { TeamError } from '@deepseek-ai/dsh-experimental-agent-team'
import type {
  TeamMemberView, TeamTaskView,
} from '@deepseek-ai/dsh-experimental-agent-team'
import { spawnPlanFrom, TEAM_AGENTS_NS } from '@deepseek-ai/dsh-experimental-team-agents'
import type { TeamAgentTemplate, TeamAgentsSettings } from '@deepseek-ai/dsh-experimental-team-agents'

export const name = 'experimental-command-team'
export const inject = ['commands', 'agentTeams', 'settings']

const USAGE = 'Usage: /team [status | interrupt <name> | message <name> <text> | spawn <template-id> [as <name>]]'

type TeamCommand =
  | { readonly kind: 'status' }
  | { readonly kind: 'interrupt'; readonly target: string }
  | { readonly kind: 'message'; readonly target: string; readonly text: string }
  | { readonly kind: 'spawn'; readonly templateId: string; readonly as?: string }
  | { readonly kind: 'invalid-interrupt' }
  | { readonly kind: 'invalid-message' }
  | { readonly kind: 'invalid-spawn' }
  | { readonly kind: 'usage' }

/** Parse only the grammar owned by `/team`; arbitrary other input is usage help. */
function parseTeamCommand(rawInput: string): TeamCommand {
  const input = rawInput.trim()
  if (input.length === 0 || input.toLowerCase() === 'status') return { kind: 'status' }
  const control = input.toLowerCase()
  if (control === 'interrupt') return { kind: 'invalid-interrupt' }
  if (/^interrupt(?=\s)/iu.test(input)) {
    const target = input.slice('interrupt'.length).trim()
    return target.length === 0 ? { kind: 'invalid-interrupt' } : { kind: 'interrupt', target }
  }
  const messageMatch = /^message\s+(\S+)\s+(.+)$/u.exec(input)
  if (messageMatch !== null) {
    return { kind: 'message', target: messageMatch[1] as string, text: messageMatch[2] as string }
  }
  if (/^message(?=\s|$)/iu.test(input)) return { kind: 'invalid-message' }
  if (control === 'spawn') return { kind: 'invalid-spawn' }
  const spawnMatch = /^spawn\s+(\S+)(?:\s+as\s+(\S+))?$/u.exec(input)
  if (spawnMatch !== null) {
    return {
      kind: 'spawn',
      templateId: spawnMatch[1] as string,
      ...spawnMatch[2] !== undefined ? { as: spawnMatch[2] } : {},
    }
  }
  if (/^spawn(?=\s)/iu.test(input)) return { kind: 'invalid-spawn' }
  return { kind: 'usage' }
}

/** One roster row rendered for the human. */
function renderMember(member: TeamMemberView): string {
  const notes = member.diagnostics.length > 0 ? ` (${member.diagnostics.join('; ')})` : ''
  return `${member.name}: ${member.status}${notes}`
}

/** One task-board row rendered for the human. */
function renderTask(task: TeamTaskView): string {
  const owner = task.ownerName === undefined ? 'unowned' : task.ownerName
  const blockers = task.blockedBy.length > 0 ? ` blocked by ${task.blockedBy.join(', ')}` : ''
  return `${task.id} [${task.status}] ${task.subject} — ${owner} (r${task.revision})${blockers}`
}

/** Execute one parsed human command through the Team domain that owns state. */
async function executeTeamCommand(ctx: Context, invocation: CommandInvocation): Promise<CommandResult> {
  const command = parseTeamCommand(invocation.rawInput)
  const membership = ctx.agentTeams.tryMembership(invocation.agent)
  if (membership === undefined) {
    return {
      kind: 'error',
      text: `This session is not an Agent Team member. ${USAGE}`,
    }
  }
  if (command.kind === 'invalid-interrupt') {
    return { kind: 'error', text: `Interrupt needs a teammate name.\n${USAGE}` }
  }
  if (command.kind === 'invalid-message') {
    return { kind: 'error', text: `Message needs a teammate name and text.\n${USAGE}` }
  }
  if (command.kind === 'invalid-spawn') {
    return { kind: 'error', text: `Spawn needs a template id and optional "as <name>".\n${USAGE}` }
  }
  if (command.kind === 'usage') {
    return { kind: 'error', text: USAGE }
  }
  try {
    if (command.kind === 'spawn') {
      if (membership.role !== 'lead') {
        return { kind: 'error', text: 'Only the Team Lead may spawn a teammate.' }
      }
      const settings = ctx.settings.get(TEAM_AGENTS_NS) as TeamAgentsSettings | undefined
      if (settings === undefined) {
        return { kind: 'error', text: 'The team agent templates plugin is not active in this deployment.' }
      }
      const template: TeamAgentTemplate | undefined = settings.templates[command.templateId]
      if (template === undefined) {
        const available = Object.keys(settings.templates).sort().join(', ')
        return {
          kind: 'error',
          text: `No template "${command.templateId}".${available === '' ? '' : ` Available: ${available}.`}`,
        }
      }
      const plan = spawnPlanFrom(template, command.templateId, command.as)
      const spawned = await ctx.agentTeams.spawnTeammate(invocation.agent, {
        name: plan.name,
        description: plan.description,
        prompt: [...plan.prompt],
        context: 'fresh',
        provider: 'spawn',
        signal: new AbortController().signal,
        ...plan.toolFilter !== undefined ? { toolFilter: plan.toolFilter } : {},
        ...plan.agentOptions !== undefined ? { agentOptions: plan.agentOptions } : {},
        persona: plan.persona,
      })
      return {
        kind: 'success',
        text: `Spawned ${spawned.member.name} from template ${command.templateId} (${spawned.member.status}).`,
      }
    }
    if (command.kind === 'status') {
      const members = ctx.agentTeams.listMembers(invocation.agent)
      const tasks = ctx.agentTeams.listTasks(invocation.agent)
      return {
        kind: 'success',
        text: [
          `Team ${membership.name} (${membership.role})`,
          'Roster:',
          ...members.map(renderMember),
          ...(tasks.length > 0 ? ['Tasks:', ...tasks.map(renderTask)] : ['Tasks: none']),
          '',
          `Commands: ${USAGE}`,
        ].join('\n'),
      }
    }
    if (command.kind === 'interrupt') {
      if (membership.role !== 'lead') {
        return { kind: 'error', text: 'Only the Team Lead may interrupt a teammate.' }
      }
      const before = ctx.agentTeams.interrupt(invocation.agent, command.target)
      return {
        kind: 'success',
        text: `Interrupted ${command.target} (was ${before.previousStatus}).`,
      }
    }
    const sent = await ctx.agentTeams.sendMessage(invocation.agent, {
      target: command.target,
      content: [{ type: 'text', text: command.text }],
      delivery: 'wakeup',
      signal: new AbortController().signal,
    })
    return {
      kind: 'success',
      text: `Message ${sent.messageId} to ${command.target}: ${sent.status}.`,
    }
  } catch (error: unknown) {
    if (error instanceof TeamError) {
      return { kind: 'error', text: `Team command failed: ${error.message}` }
    }
    throw error
  }
}

/** Register the `/team` human command for every composed command adapter. */
export function apply(ctx: Context): void {
  ctx.commands.register({
    name: 'team',
    description: 'inspect and control this session Agent Team',
    input: { hint: '[status | interrupt <name> | message <name> <text>]' },
    handler: invocation => executeTeamCommand(ctx, invocation),
  })
}
