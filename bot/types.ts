import 'server-only'
import type { Context, SessionFlavor } from 'grammy'
import type { ConversationFlavor } from '@grammyjs/conversations'
import type { BriefState } from './flows/brief-flow'

export type EntryUtm = {
  cluster: string // 'lm' | 'wb' | 'bt' | 'ma' | 'ai' | 'tr' | 'ct' | 'organic'
  section: string
  ts: number
}

export type SessionData = {
  entryUtm?: EntryUtm
  brief?: BriefState
  inboxAckAt?: number // когда последний раз ответили на обычное сообщение
  userId?: number // internal DB user id (cached)
  // for /redeem flow when admin uses force-reply
  pendingRedeemPromocodeId?: number
}

export type MyContext = Context & SessionFlavor<SessionData> & ConversationFlavor<Context>
