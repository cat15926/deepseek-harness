/** Aggregated team console panel derived from assembled Chat nodes. */

import type {
  TeamMemberChatData, TeamMessageChatData, TeamTaskChatData,
} from './team-events.ts'

/** One keyed Chat node reduced to its kind and renderer payload. */
export interface TeamPanelNode {
  readonly kind: string
  readonly data: unknown
}

/** The dock's whole view of one team, derived per snapshot change. */
export interface TeamPanelData {
  readonly members: readonly TeamMemberChatData[]
  readonly pending: readonly TeamTaskChatData[]
  readonly inProgress: readonly TeamTaskChatData[]
  readonly completed: readonly TeamTaskChatData[]
  readonly pendingMessages: readonly TeamMessageChatData[]
}

/**
 * Derive the team panel from every assembled Chat node.
 * @param nodes - keyed Chat node values of one conversation snapshot.
 * @returns the aggregated panel, or null when no team node exists yet.
 */
export function deriveTeamPanel(nodes: Iterable<TeamPanelNode>): TeamPanelData | null {
  const members: TeamMemberChatData[] = []
  const tasks: TeamTaskChatData[] = []
  const messages: TeamMessageChatData[] = []
  for (const node of nodes) {
    if (node.kind === 'team-member') members.push(node.data as TeamMemberChatData)
    else if (node.kind === 'team-task') tasks.push(node.data as TeamTaskChatData)
    else if (node.kind === 'team-message') messages.push(node.data as TeamMessageChatData)
  }
  if (members.length === 0 && tasks.length === 0 && messages.length === 0) return null
  return {
    members,
    pending: tasks.filter(task => task.status === 'pending'),
    inProgress: tasks.filter(task => task.status === 'in_progress'),
    completed: tasks.filter(task => task.status === 'completed'),
    pendingMessages: messages.filter(message => !message.delivered),
  }
}
