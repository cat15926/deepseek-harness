/** Peer mailbox Chat renderer. */

import { StateDot } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import css from './TeamCards.module.css'

/** Complete keyed Chat renderer props. */
export type TeamMessageCardProps =
  PropsRuntime<'conversation.chat.node', 'team-message'>
  & PropsLocale<'teamConsole'>

/** Render one mailbox timeline row. */
export function TeamMessageCard({ node, t }: TeamMessageCardProps) {
  const data = node.data
  return (
    <div className={css.root} data-message-delivered={data.delivered ? 'true' : 'false'}>
      <div className={css.head}>
        <StateDot state={data.delivered ? 'done' : 'ongoing'} />
        <span className={css.typeLabel}>{t('message.title')}</span>
        <span className={css.title}>{data.senderName}</span>
        <span className={css.badge} data-state={data.delivered ? 'done' : 'ongoing'}>
          {t(`message.status.${data.delivered ? 'delivered' : 'queued'}`)}
        </span>
        <span className={css.badge}>{t(`message.delivery.${data.delivery}`)}</span>
      </div>
      <div className={`${css.meta} ${css.metaMono}`}>{t('message.to', { target: data.targetId })}</div>
      <div className={css.body}>{data.text === '' ? t('message.empty') : data.text}</div>
    </div>
  )
}
