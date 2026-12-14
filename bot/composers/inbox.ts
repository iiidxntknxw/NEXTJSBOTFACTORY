import 'server-only'
import { Composer, InlineKeyboard } from 'grammy'
import type { User } from 'grammy/types'
import { siteConfig } from '../../lib/site'
import { BRIEF_BTN_START } from '../copy/brief'
import { INBOX_ACK, INBOX_FAILED } from '../copy/inbox'
import { escapeHtml } from '../flows/brief-render'
import { CB_BRIEF_START } from '../flows/legacy-quiz'
import type { MyContext } from '../types'

const ACK_INTERVAL_MS = 60 * 60 * 1000
const INLINE_LIMIT = 3500 // запас до лимита Telegram в 4096 знаков

export type InboxDeps = { ownerChatId: () => string | undefined; now: () => number }

// Ссылка на чат стоит в тексте, а не в кнопке: кнопку Telegram отклоняет вместе со всем
// сообщением, если человек закрыл ссылку на свой профиль.
function ownerTitle(from: User): string {
  const username = from.username ? `@${escapeHtml(from.username)} · ` : ''
  return `Сообщение в боте от ${escapeHtml(from.first_name)}\n${username}<a href="tg://user?id=${from.id}">открыть чат</a>`
}

// Обычные сообщения вне опроса пересылаются владельцу, раньше они пропадали.
// Ставится последним: опрос, погашение промокода и команды разбирают своё раньше.
export function createInboxComposer(deps: InboxDeps): Composer<MyContext> {
  const composer = new Composer<MyContext>()

  composer
    .chatType('private')
    .on(['message:text', 'message:file', 'message:contact', 'message:location'], async (ctx, next) => {
      const text = ctx.message.text
      if (text?.startsWith('/')) return next()

      try {
        const owner = deps.ownerChatId()
        if (!owner) throw new Error('TG_ADMIN_CHAT_ID is not set')
        const title = ownerTitle(ctx.from)
        const body = text === undefined ? undefined : escapeHtml(text)
        const inline = body !== undefined && body.length <= INLINE_LIMIT
        await ctx.api.sendMessage(owner, inline ? `${title}\n\n${body}` : title, {
          parse_mode: 'HTML',
          link_preview_options: { is_disabled: true },
        })
        if (!inline) await ctx.copyMessage(owner)
      } catch (err) {
        console.error('[inbox] message was not delivered to the owner:', err)
        await ctx.reply(INBOX_FAILED(siteConfig.url))
        return
      }

      // Человек часто пишет несколькими сообщениями подряд, отвечаем на них один раз.
      const now = deps.now()
      if (ctx.session.inboxAckAt && now - ctx.session.inboxAckAt < ACK_INTERVAL_MS) return
      ctx.session.inboxAckAt = now
      await ctx.reply(INBOX_ACK, {
        reply_markup: new InlineKeyboard().text(BRIEF_BTN_START, CB_BRIEF_START),
      })
    })

  return composer
}
