import { Bot, MemorySessionStorage, session, type Middleware } from 'grammy'
import type { UserFromGetMe } from 'grammy/types'
import { createBriefComposer, legacyQuizRedirect, type BriefDeps } from '../../bot/composers/brief'
import type { MyContext, SessionData } from '../../bot/types'

export type ApiCall = { method: string; payload: Record<string, unknown> }

const botInfo: UserFromGetMe = {
  id: 1,
  is_bot: true,
  first_name: 'Test',
  username: 'test_bot',
  can_join_groups: false,
  can_read_all_group_messages: false,
  can_manage_bots: false,
  supports_inline_queries: false,
  can_connect_to_business: false,
  has_main_web_app: false,
  has_topics_enabled: false,
  allows_users_to_create_topics: false,
}

const fromOf = (userId: number) => ({
  id: userId,
  is_bot: false as const,
  first_name: 'Анна',
  username: 'anna',
  language_code: 'ru',
})
const chatOf = (userId: number) => ({ id: userId, type: 'private' as const, first_name: 'Анна' })

let updateId = 1000

export const textUpdate = (userId: number, text: string) => ({
  update_id: ++updateId,
  message: { message_id: updateId, date: 0, chat: chatOf(userId), from: fromOf(userId), text },
})

export const voiceUpdate = (userId: number) => ({
  update_id: ++updateId,
  message: {
    message_id: updateId,
    date: 0,
    chat: chatOf(userId),
    from: fromOf(userId),
    voice: { file_id: 'f', file_unique_id: 'u', duration: 1 },
  },
})

export const callbackUpdate = (userId: number, data: string) => ({
  update_id: ++updateId,
  callback_query: {
    id: `cb${updateId}`,
    from: fromOf(userId),
    chat_instance: 'x',
    data,
    message: { message_id: 10, date: 0, chat: chatOf(userId), text: 'вопрос' },
  },
})

// Настоящий grammY с перехватом вызовов Telegram и сессией в памяти. Всё, что не
// обработал композер квиза, попадает в fellThrough: так видно, что вызван next().
export function makeHarness(deps: BriefDeps, options: { legacyRedirect?: boolean; extra?: Middleware<MyContext>[]; fail?: (method: string) => boolean } = {}) {
  const calls: ApiCall[] = []
  const fellThrough: string[] = []
  const storage = new MemorySessionStorage<SessionData>()
  let messageId = 100

  const bot = new Bot<MyContext>('1:test', { botInfo })
  bot.api.config.use(async (_prev, method, payload) => {
    calls.push({ method, payload: payload as Record<string, unknown> })
    if (options.fail?.(method)) return { ok: false, error_code: 400, description: 'refused in the test' } as never
    const result =
      method === 'sendMessage'
        ? {
            message_id: ++messageId,
            date: 0,
            chat: { id: (payload as { chat_id: number }).chat_id, type: 'private' },
            text: (payload as { text?: string }).text ?? '',
          }
        : true
    return { ok: true, result } as never
  })
  bot.use(
    session({
      initial: () => ({}),
      storage,
      getSessionKey: (ctx) => String(ctx.chat?.id ?? ctx.from?.id),
    })
  )
  if (options.legacyRedirect) bot.use(legacyQuizRedirect())
  bot.use(createBriefComposer(deps))
  for (const middleware of options.extra ?? []) bot.use(middleware)
  bot.use(async (ctx) => {
    fellThrough.push(ctx.message?.text ?? ctx.callbackQuery?.data ?? '(other)')
  })

  const messages = () =>
    calls.filter((c) => c.method === 'sendMessage').map((c) => c.payload as { text: string; reply_markup?: { inline_keyboard: Array<Array<{ text: string; callback_data?: string; url?: string }>> } })

  return {
    calls,
    fellThrough,
    storage,
    messages,
    lastMessage: () => messages().at(-1),
    send: (update: Parameters<Bot<MyContext>['handleUpdate']>[0]) => bot.handleUpdate(update),
    session: (userId: number) => storage.read(String(userId)),
  }
}
