import 'server-only'
import { Bot, session } from 'grammy'
import { adminComposer } from './composers/admin'
import { createBriefComposer, legacyQuizRedirect } from './composers/brief'
import { faqComposer } from './composers/faq'
import { createInboxComposer } from './composers/inbox'
import { membershipComposer } from './composers/membership'
import { pdfComposer } from './composers/pdf'
import { promocodeComposer } from './composers/promocode'
import { startComposer } from './composers/start'
import { UNKNOWN_COMMAND } from './copy/ru'
import { attachErrorHandler } from './middleware/error-handler'
import { PostgresStorageAdapter, getInitialSession } from './middleware/session'
import { finishBrief } from './services/brief-service'
import { recordConsent, startQuizSession, upsertUser } from './services/lead-service'
import type { MyContext } from './types'

export { BOT_COMMANDS } from './commands'

let cachedBot: Bot<MyContext> | null = null

export function getBot(): Bot<MyContext> {
  if (cachedBot) return cachedBot

  const token = process.env.TG_BOT_TOKEN
  if (!token) {
    throw new Error('TG_BOT_TOKEN is not set. See SETUP.md.')
  }

  const bot = new Bot<MyContext>(token)

  bot.use(
    session({
      initial: getInitialSession,
      storage: new PostgresStorageAdapter(),
      getSessionKey: (ctx) => {
        // Используем chatId как ключ — поддерживает приватные чаты и группы
        const chatId = ctx.chat?.id ?? ctx.from?.id
        return chatId ? String(chatId) : undefined
      },
    })
  )

  // Отслеживание блокировки бота (my_chat_member) — независимо от текстовых апдейтов.
  bot.use(membershipComposer)

  // Порядок важен: admin сначала (его /redeem может ловить force-reply text),
  // затем все остальные composers, затем fallback.
  bot.use(adminComposer)
  bot.use(startComposer)
  // Кнопка старого квиза (FAQ, старые сообщения чата) ведёт в новый квиз.
  bot.use(legacyQuizRedirect())
  // Квиз: до faq и fallback, чтобы ловить ответы текстом.
  bot.use(
    createBriefComposer({
      now: Date.now,
      upsertUser,
      recordConsent,
      startSession: startQuizSession,
      finish: finishBrief,
    })
  )
  bot.use(pdfComposer)
  bot.use(faqComposer)
  bot.use(promocodeComposer)

  // Обычные сообщения, которые никто выше не разобрал, уходят владельцу.
  bot.use(createInboxComposer({ ownerChatId: () => process.env.TG_ADMIN_CHAT_ID, now: Date.now }))

  // Fallback на неизвестную команду
  bot.on('message:text', async (ctx) => {
    if (ctx.message.text.startsWith('/')) {
      await ctx.reply(UNKNOWN_COMMAND)
    }
  })

  attachErrorHandler(bot)
  cachedBot = bot
  return bot
}
