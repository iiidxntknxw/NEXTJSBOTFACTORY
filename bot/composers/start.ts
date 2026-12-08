import 'server-only'
import { Composer, InlineKeyboard } from 'grammy'
import { WELCOME } from '../copy/ru'
import { upsertUser } from '../services/lead-service'
import { renderWelcome } from '../flows/brief-render'
import { decodeStartPayload, entryPageName } from '../flows/entry'
import { briefVisible, isAdminUserId, quizMode } from '../flows/quiz-mode'
import { welcomeButtons } from '../flows/welcome'
import type { MyContext } from '../types'

export const startComposer = new Composer<MyContext>()

// Текст и клавиатура приветствия. Режим читается при каждом обращении, чтобы смена
// QUIZ_V2_MODE работала сразу после перевыкладки.
function welcomeFor(ctx: MyContext) {
  const mode = quizMode(process.env.QUIZ_V2_MODE)
  const admin = isAdminUserId(ctx.from?.id)

  const keyboard = new InlineKeyboard()
  welcomeButtons(mode, admin).forEach((button, index) => {
    if (index > 0) keyboard.row()
    keyboard.text(button.text, button.callback)
  })

  if (briefVisible(mode, admin)) {
    return {
      text: renderWelcome(ctx.from?.first_name, entryPageName(ctx.session.entryUtm)),
      options: {
        reply_markup: keyboard,
        parse_mode: 'HTML' as const,
        link_preview_options: { is_disabled: true },
      },
    }
  }
  return {
    text: WELCOME(ctx.from?.first_name),
    options: { reply_markup: keyboard, parse_mode: 'Markdown' as const },
  }
}

startComposer.command('start', async (ctx) => {
  const payloadRaw = ctx.match || undefined
  const entry = decodeStartPayload(typeof payloadRaw === 'string' ? payloadRaw : undefined)

  ctx.session.entryUtm = entry
  ctx.session.brief = undefined // /start начинает разговор заново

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

  const { text, options } = welcomeFor(ctx)
  await ctx.reply(text, options)
})

// Когда пользователь жмёт "В меню" из любого ветка
startComposer.callbackQuery('flow:menu', async (ctx) => {
  await ctx.answerCallbackQuery()
  const { text, options } = welcomeFor(ctx)
  try {
    await ctx.editMessageText(text, options)
  } catch {
    await ctx.reply(text, options)
  }
})
