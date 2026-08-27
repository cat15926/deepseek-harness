/** Shared task-board Chat renderer. */

import { StateDot, type StateDotState } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { TeamTaskChatData } from './team-events.ts'
import css from './TeamCards.module.css'

/** Complete keyed Chat renderer props. */
export type TeamTaskCardProps =
  PropsRuntime<'conversation.chat.node', 'team-task'>
  & PropsLocale<'teamConsole'>

/** Map a task status to its state-dot color. */
function dotState(status: TeamTaskChatData['status']): StateDotState {
  switch (status) {
    case 'pending': return 'warning'
    case 'in_progress': return 'ongoing'
    case 'completed': return 'done'
    case 'deleted': return 'error'
    /* v8 ignore next -- TeamTaskStatus is closed and every variant is handled above. */
    default: return status satisfies never
  }
}

/** Render one task-board row. */
export function TeamTaskCard({ node, t }: TeamTaskCardProps) {
  const data = node.data
  const owner = data.ownerId === undefined ? t('task.unowned') : String(data.ownerId)
  const meta = [
    `${owner} · ${t('task.revision', { revision: data.revision })}`,
    data.blockedBy.length > 0 ? t('task.blockedBy', { ids: data.blockedBy.join(', ') }) : null,
    data.writeScopes.length > 0 ? t('task.writeScopes', { scopes: data.writeScopes.join(', ') }) : null,
  ].filter((part): part is string => part !== null).join(' · ')
  return (
    <div className={css.root} data-task-status={data.status}>
      <div className={css.head}>
        <StateDot state={dotState(data.status)} />
        <span className={css.typeLabel}>{t('task.title')}</span>
        <span className={`${css.title} ${data.status === 'deleted' ? css.titleDeleted : ''}`.trim()}>
          {`${data.taskId} ${data.subject}`}
        </span>
        <span className={css.badge} data-state={dotState(data.status)}>
          {t(`task.status.${data.status}`)}
        </span>
      </div>
      <div className={css.meta}>{meta}</div>
      {data.description !== '' && <div className={css.body}>{data.description}</div>}
    </div>
  )
}
