/** Teammate lifecycle Chat renderer. */

import { StateDot, type StateDotState } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { TeamConsoleActions } from './actions.ts'
import type { TeamMemberChatData } from './team-events.ts'
import css from './TeamCards.module.css'

/** Complete keyed Chat renderer props. */
export type TeamMemberCardProps =
  PropsRuntime<'conversation.chat.node', 'team-member'>
  & PropsLocale<'teamConsole'>
  & TeamConsoleActions

/** Map a teammate phase to its state-dot color. */
function dotState(phase: TeamMemberChatData['phase']): StateDotState {
  switch (phase) {
    case 'provisioning': return 'ongoing'
    case 'active': return 'done'
    case 'failed': return 'error'
    /* v8 ignore next -- TeamMemberPhase is closed and every variant is handled above. */
    default: return phase satisfies never
  }
}

/** Render one teammate lifecycle row. */
export function TeamMemberCard({ node, t, openSession, runCommand, sessionId }: TeamMemberCardProps) {
  const data = node.data
  return (
    <div className={css.root} data-member-phase={data.phase}>
      <div className={css.head}>
        <StateDot state={dotState(data.phase)} />
        <span className={css.typeLabel}>{t('member.title')}</span>
        <span className={css.title}>{data.name}</span>
        <span className={css.badge} data-state={dotState(data.phase)}>
          {t(`member.phase.${data.phase}`)}
        </span>
      </div>
      <div className={css.meta}>
        {`${data.provider} · ${t(`member.context.${data.context}`)} · ${data.description}`}
      </div>
      {data.error !== undefined && <div className={css.error}>{data.error}</div>}
      <div className={css.actions}>
        <button type="button" className={css.action} onClick={() => { openSession(data.memberSessionId) }}>
          {t('member.open')}
        </button>
        {data.phase === 'active' && (
          <button
            type="button"
            className={css.action}
            onClick={() => { runCommand(sessionId, `/team interrupt ${data.name}`) }}
          >
            {t('member.interrupt')}
          </button>
        )}
      </div>
    </div>
  )
}
