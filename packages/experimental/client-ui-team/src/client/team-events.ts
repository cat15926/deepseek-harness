/** Team event typing shared by the Agent Teams Conversation Definitions. */

import type {
  TeamMemberPhase, TeamMessageSnapshot, TeamTaskStatus,
} from '@deepseek-ai/dsh-experimental-agent-team'
import type { SessionId } from '@deepseek-ai/dsh-session/types'

// Pull the `team/*` SessionEventMap merges into this compilation without a
// runtime edge; the Host agent-team package owns the events themselves.
import type {} from '@deepseek-ai/dsh-experimental-agent-team'

/** Renderer payload for one teammate lifecycle row. */
export interface TeamMemberChatData {
  readonly memberSessionId: SessionId
  readonly name: string
  readonly description: string
  readonly provider: string
  readonly context: 'fresh' | 'fork'
  readonly phase: TeamMemberPhase
  readonly error?: string
}

/** Renderer payload for one task-board row. */
export interface TeamTaskChatData {
  readonly taskId: string
  readonly subject: string
  readonly description: string
  readonly status: TeamTaskStatus
  readonly ownerId?: SessionId
  readonly blockedBy: readonly string[]
  readonly writeScopes: readonly string[]
  readonly revision: number
}

/** Renderer payload for one mailbox timeline row. */
export interface TeamMessageChatData {
  readonly messageId: string
  readonly senderId: SessionId
  readonly senderName: string
  readonly targetId: SessionId
  readonly delivery: 'quiet' | 'wakeup'
  /** Text-block content joined with newlines; non-text blocks are omitted. */
  readonly text: string
  readonly delivered: boolean
}

/**
 * Project one queued peer message to its renderer payload.
 * @param message - durable mailbox snapshot carried by `team/message/queued`.
 * @param delivered - whether `team/message/delivered` acked it.
 * @returns the timeline row payload.
 */
export function projectTeamMessage(
  message: TeamMessageSnapshot,
  delivered: boolean,
): TeamMessageChatData {
  const texts: string[] = []
  for (const block of message.content) {
    // Merge-extensible union: only the text tag carries displayable text and
    // every other tag falls through unchanged.
    if (block.type === 'text') texts.push(block.text)
  }
  return {
    messageId: String(message.id),
    senderId: message.senderId,
    senderName: message.senderName,
    targetId: message.targetId,
    delivery: message.delivery,
    text: texts.join('\n'),
    delivered,
  }
}
