/** Browser plugin for durable Agent Teams Conversation Nodes. */

import type { ClientContext, SessionId } from '@deepseek-ai/dsh-client-runtime/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import { TeamDock } from './TeamDock.tsx'
import { TeamMemberCard } from './TeamMemberCard.tsx'
import { TeamMessageCard } from './TeamMessageCard.tsx'
import { TeamTaskCard } from './TeamTaskCard.tsx'
import type { TeamConsoleActions } from './actions.ts'
import { teamMemberDefinition } from './definitions/team-member.ts'
import { teamMessageDefinition } from './definitions/team-message.ts'
import { teamTaskDefinition } from './definitions/team-task.ts'
import { en, NS, type TeamConsoleKey, zh } from './locales.ts'

export { teamMemberDefinition } from './definitions/team-member.ts'
export { teamMessageDefinition } from './definitions/team-message.ts'
export { teamTaskDefinition } from './definitions/team-task.ts'
export type { TeamConsoleActions } from './actions.ts'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** Agent Teams console copy. */
    teamConsole: TeamConsoleKey
  }
}

/** Required services for Definitions, keyed renderers, actions, and copy. */
export const inject = ['conversationEvents', 'slots', 'locale', 'sessions', 'remote', 'remote.commands']

/** Narrowed client faces: the Host agent-team types also merge a `sessions` member. */
interface ClientSessionsFace {
  open(id: SessionId): void
}

/** Narrowed wire face: the remote registry lives in a program this package does not reference. */
interface ClientCommandsFace {
  commands: { execute(sessionId: SessionId, line: string, args: readonly unknown[]): Promise<unknown> }
}

/** Build the shared renderer action face from this plugin's context access. */
function consoleActions(ctx: ClientContext): TeamConsoleActions {
  return {
    openSession: (id: SessionId) => {
      (ctx.sessions as unknown as ClientSessionsFace).open(id)
    },
    runCommand: (sessionId: SessionId, line: string) => {
      void (ctx.remote as unknown as ClientCommandsFace).commands.execute(sessionId, line, [])
    },
  }
}

/** Register the Agent Teams Definitions, dictionary, and keyed Chat renderers. */
export function apply(ctx: ClientContext): void {
  ctx.conversationEvents.register(teamMemberDefinition)
  ctx.conversationEvents.register(teamTaskDefinition)
  ctx.conversationEvents.register(teamMessageDefinition)
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'client-ui-team: dictionaries')
  ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
    name: 'conversation.chat.node',
    key: 'team-member',
    locale: NS,
    inject: (): TeamConsoleActions => consoleActions(ctx),
  }, TeamMemberCard))
  ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
    name: 'conversation.chat.node',
    key: 'team-task',
    locale: NS,
  }, TeamTaskCard))
  ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
    name: 'conversation.chat.node',
    key: 'team-message',
    locale: NS,
  }, TeamMessageCard))
  ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
    name: 'conversation.input.dock',
    id: 'team',
    order: 5,
    locale: NS,
  }, TeamDock))
}
