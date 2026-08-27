/** Teammate lifecycle Conversation Definition. */

import type {
  ChatConversationViewNode, ConversationNodeDefinition,
} from '@deepseek-ai/dsh-client-runtime/client'
import type { TeamMemberSnapshot } from '@deepseek-ai/dsh-experimental-agent-team'
import type { TeamMemberChatData } from '../team-events.ts'

declare module '@deepseek-ai/dsh-client-ui-conversation/client' {
  interface ChatNodeDataMap {
    /** One teammate's durable lifecycle, keyed by member Session identity. */
    'team-member': TeamMemberChatData
  }
}

/** Render the current teammate snapshot as its Chat payload. */
function projectMember(member: TeamMemberSnapshot): TeamMemberChatData {
  return {
    memberSessionId: member.id,
    name: member.name,
    description: member.description,
    provider: member.provider,
    context: member.context,
    phase: member.phase,
    ...member.error === undefined ? {} : { error: member.error },
  }
}

/** Durable `team/member` event family folded into one keyed Chat node. */
export const teamMemberDefinition: ConversationNodeDefinition<TeamMemberSnapshot> = {
  kind: 'team-member',
  target: 'chat',
  match: (event) => {
    if (event.type !== 'team/member') return null
    // The first event for one member id is always the provisioning snapshot;
    // every later event replaces the whole snapshot.
    return {
      id: String(event.data.member.id),
      role: event.data.member.phase === 'provisioning' ? 'start' : 'update',
    }
  },
  start: (_context, match) => {
    if (match.event.type !== 'team/member') {
      throw new Error('team-member start requires team/member')
    }
    return match.event.data.member
  },
  update: (context, match) => {
    if (match.event.type !== 'team/member') return context.state
    return match.event.data.member
  },
  buildViewNode: (context): ChatConversationViewNode | null => {
    if (context.start === undefined || context.state === undefined) return null
    return {
      key: context.key,
      kind: 'team-member',
      id: context.id,
      target: 'chat',
      anchorSeq: context.start.event.seq,
      location: context.start.location,
      visibility: 'visible',
      data: projectMember(context.state),
    }
  },
}
