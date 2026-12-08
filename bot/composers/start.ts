import 'server-only'
import { Composer, InlineKeyboard } from 'grammy'
import { BTN, WELCOME } from '../copy/ru'
import { upsertUser } from '../services/lead-service'
import { decodeStartPayload } from '../flows/entry'
import type { MyContext } from '../types'

export const startComposer = new Composer<MyContext>()

function welcomeKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text(BTN.startQuiz, 'flow:quiz:start')
    .row()
    .text(BTN.faq, 'flow:faq:menu')
}

startComposer.command('start', async (ctx) => {
  const payloadRaw = ctx.match || undefined
  const entry = decodeStartPayload(typeof payloadRaw === 'string' ? payloadRaw : undefined)

  ctx.session.entryUtm = entry

  // Фиксируем пользователя сразу на /start — даже если он не пойдёт в квиз.
  if (ctx.from) {
    try {
      const user = await upsertUser({
        tgUserId: ctx.from.id,
        tgUsername: ctx.from.username ?? null,
        firstName: ctx.from.first_name ?? null,
        langCode: ctx.from.language_code ?? null,
      })
      ctx.session.userId = user.id
    } catch (err) {
      console.error('[start] upsertUser failed:', err)
    }
  }

  const firstName = ctx.from?.first_name
  await ctx.reply(WELCOME(firstName), {
    reply_markup: welcomeKeyboard(),
    parse_mode: 'Markdown',
  })
})

// Когда пользователь жмёт "В меню" из любого ветка
startComposer.callbackQuery('flow:menu', async (ctx) => {
  await ctx.answerCallbackQuery()
  const firstName = ctx.from?.first_name
  try {
    await ctx.editMessageText(WELCOME(firstName), {
      reply_markup: welcomeKeyboard(),
      parse_mode: 'Markdown',
    })
  } catch {
    await ctx.reply(WELCOME(firstName), {
      reply_markup: welcomeKeyboard(),
      parse_mode: 'Markdown',
    })
  }
})
