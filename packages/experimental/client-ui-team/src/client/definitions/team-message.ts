/** Peer mailbox Conversation Definition. */

import type {
  ChatConversationViewNode, ConversationNodeDefinition,
} from '@deepseek-ai/dsh-client-runtime/client'
import type { TeamMessageSnapshot } from '@deepseek-ai/dsh-experimental-agent-team'
import { projectTeamMessage, type TeamMessageChatData } from '../team-events.ts'

declare module '@deepseek-ai/dsh-client-ui-conversation/client' {
  interface ChatNodeDataMap {
    /** One peer message from durable queue through delivery acknowledgement. */
    'team-message': TeamMessageChatData
  }
}

/** Folded mailbox state: the queued snapshot plus its delivery edge. */
export interface TeamMessageState {
  readonly message: TeamMessageSnapshot
  readonly delivered: boolean
}

/** Durable `team/message/*` event family folded into one keyed Chat node. */
export const teamMessageDefinition: ConversationNodeDefinition<TeamMessageState> = {
  kind: 'team-message',
  target: 'chat',
  match: (event) => {
    if (event.type === 'team/message/queued') {
      return { id: String(event.data.message.id), role: 'start' }
    }
    if (event.type === 'team/message/delivered') {
      return { id: String(event.data.messageId), role: 'update' }
    }
    return null
  },
  start: (_context, match) => {
    if (match.event.type !== 'team/message/queued') {
      throw new Error('team-message start requires team/message/queued')
    }
    return { message: match.event.data.message, delivered: false }
  },
  update: (context, match) => {
    if (match.event.type !== 'team/message/delivered') return context.state
    return { message: context.state.message, delivered: true }
  },
  buildViewNode: (context): ChatConversationViewNode | null => {
    if (context.start === undefined || context.state === undefined) return null
    return {
      key: context.key,
      kind: 'team-message',
      id: context.id,
      target: 'chat',
      anchorSeq: context.start.event.seq,
      location: context.start.location,
      visibility: 'visible',
      data: projectTeamMessage(context.state.message, context.state.delivered),
    }
  },
}
