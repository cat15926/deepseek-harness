/** Shared task-board Conversation Definition. */

import type {
  ChatConversationViewNode, ConversationNodeDefinition,
} from '@deepseek-ai/dsh-client-runtime/client'
import type { TeamTaskSnapshot } from '@deepseek-ai/dsh-experimental-agent-team'
import type { TeamTaskChatData } from '../team-events.ts'

declare module '@deepseek-ai/dsh-client-ui-conversation/client' {
  interface ChatNodeDataMap {
    /** One task's durable value history, keyed by Team-local task identity. */
    'team-task': TeamTaskChatData
  }
}

/** Render the current task snapshot as its Chat payload. */
function projectTask(task: TeamTaskSnapshot): TeamTaskChatData {
  return {
    taskId: String(task.id),
    subject: task.subject,
    description: task.description,
    status: task.status,
    ...task.ownerId === undefined ? {} : { ownerId: task.ownerId },
    blockedBy: task.blockedBy.map(String),
    writeScopes: task.writeScopes,
    revision: task.revision,
  }
}

/** Durable `team/task` event family folded into one keyed Chat node. */
export const teamTaskDefinition: ConversationNodeDefinition<TeamTaskSnapshot> = {
  kind: 'team-task',
  target: 'chat',
  match: (event) => {
    if (event.type !== 'team/task') return null
    // Revision one is the creation snapshot; every later revision replaces
    // the whole snapshot at the same task id.
    return {
      id: String(event.data.task.id),
      role: event.data.task.revision === 1 ? 'start' : 'update',
    }
  },
  start: (_context, match) => {
    if (match.event.type !== 'team/task') {
      throw new Error('team-task start requires team/task')
    }
    return match.event.data.task
  },
  update: (context, match) => {
    if (match.event.type !== 'team/task') return context.state
    return match.event.data.task
  },
  buildViewNode: (context): ChatConversationViewNode | null => {
    if (context.start === undefined || context.state === undefined) return null
    return {
      key: context.key,
      kind: 'team-task',
      id: context.id,
      target: 'chat',
      anchorSeq: context.start.event.seq,
      location: context.start.location,
      visibility: 'visible',
      data: projectTask(context.state),
    }
  },
}
