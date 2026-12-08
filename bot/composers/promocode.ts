import 'server-only'
import { Composer } from 'grammy'
import { PROMOCODE_LINE, PROMO_HINT_NO_CODE, PROMO_USED } from '../copy/ru'
import { decideBriefPromo } from '../flows/promo-rule'
import { findUserByTgId } from '../services/lead-service'
import { formatExpiresAt, listPromoRecords } from '../services/promocode-service'
import type { MyContext } from '../types'

export const promocodeComposer = new Composer<MyContext>()

// /promo — показывает действующий код. Новые коды здесь не выпускаются:
// код выдаётся в конце квиза тем, кто рассказал о задаче.
promocodeComposer.command('promo', async (ctx) => {
  if (!ctx.from) return
  const user = await findUserByTgId(ctx.from.id)
  if (!user) {
    await ctx.reply('Сначала нажмите /start.')
    return
  }

  const decision = decideBriefPromo(await listPromoRecords(user.id), new Date())
  if (decision.action === 'reuse') {
    await ctx.reply(PROMOCODE_LINE(decision.code, formatExpiresAt(decision.expiresAt)), {
      parse_mode: 'Markdown',
    })
    return
  }
  await ctx.reply(decision.action === 'used' ? PROMO_USED : PROMO_HINT_NO_CODE)
})
