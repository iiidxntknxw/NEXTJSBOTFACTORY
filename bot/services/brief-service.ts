import 'server-only'
import type { Api } from 'grammy'
import type { UserRow } from '../db/schema'
import { toQuizEntries, type BriefState } from '../flows/brief-flow'
import { buildBriefLead } from '../flows/brief-lead'
import type { BriefPromo } from '../flows/promo-rule'
import type { EntryUtm } from '../types'
import { sendBriefLeadNotification } from './admin-notifier'
import { claimQuizSession, createLead, releaseQuizSession, saveQuizAnswers } from './lead-service'
import { resolveBriefPromocode } from './promocode-service'

export type FinishBriefInput = {
  user: UserRow
  state: BriefState
  entry: EntryUtm | undefined
  api: Api
}

export type FinishBriefResult = { leadId: number; promo: BriefPromo }

// Завершает анкету: сохраняет ответы, выдаёт промокод, создаёт лид и уведомляет владельца.
// Возвращает null, если сессию уже завершил параллельный запрос (повторная отправка).
export async function finishBrief(input: FinishBriefInput): Promise<FinishBriefResult | null> {
  const { user, state, entry, api } = input
  if (!(await claimQuizSession(state.sessionId))) return null

  try {
    await saveQuizAnswers(state.sessionId, toQuizEntries(state))
    const promo = await resolveBriefPromocode(user.id)
    const lead = await createLead(buildBriefLead({ userId: user.id, state, entry, promo }))
    try {
      await sendBriefLeadNotification(api, { lead, user, promo, entry })
    } catch (err) {
      // Сбой уведомления не отменяет заявку: она уже в базе и видна в Mini App.
      console.error('[brief] owner notification failed:', err)
    }
    return { leadId: lead.id, promo }
  } catch (err) {
    // Заявка не сохранена: снимаем занятие, чтобы повторная отправка последнего ответа сработала.
    await releaseQuizSession(state.sessionId).catch(() => undefined)
    throw err
  }
}
