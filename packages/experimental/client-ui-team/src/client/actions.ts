/** Injected action face shared by the team console renderers. */

import type { SessionId } from '@deepseek-ai/dsh-session/types'

/** Navigation and command dispatch injected from the plugin's own context. */
export interface TeamConsoleActions {
  readonly openSession: (id: SessionId) => void
  readonly runCommand: (sessionId: SessionId, line: string) => void
}
