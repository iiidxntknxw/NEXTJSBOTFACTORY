import { Composer, InlineKeyboard, type Middleware } from 'grammy'
import { siteConfig } from '../../lib/site'
import {
  BRIEF_BTN_CONSENT,
  BRIEF_BTN_DECLINE,
  BRIEF_BTN_PDF,
  BRIEF_BTN_PRICES,
  BRIEF_BTN_SKIP,
  BRIEF_BTN_WRITE,
  BRIEF_CONSENT,
  BRIEF_DECLINED,
  BRIEF_OLD_QUIZ_ENDED,
  BRIEF_STALE,
  BRIEF_TEXT_ONLY,
  BRIEF_TOO_SHORT,
  BRIEF_USE_BUTTONS,
} from '../copy/brief'
import { ERROR_GENERIC } from '../copy/ru'
import type { UserRow } from '../db/schema'
import {
  advance,
  isExpired,
  startBrief,
  toAnswers,
  type BriefInput,
  type BriefState,
} from '../flows/brief-flow'
import {
  BRIEF_QUESTIONS,
  orderedOptions,
  type BriefChoiceStep,
  type BriefStep,
} from '../flows/brief-questions'
import { renderFinal, renderQuestion } from '../flows/brief-render'
import { briefServiceFromEntry } from '../flows/entry'
import { CB_BRIEF_START, isLegacyQuizAnswer, legacyQuizTarget } from '../flows/legacy-quiz'
import type { FinishBriefInput, FinishBriefResult } from '../services/brief-service'
import type { MyContext } from '../types'

export { CB_BRIEF_START }
const CB_ANSWER = /^b:([A-Za-z]+):(.+)$/
const CB_CONSENT = 'flow:brief:consent'
const CB_DECLINE = 'flow:brief:decline'
const CB_REVEAL_PDF = 'reveal:pdf' // обработчик живёт в composers/pdf.ts

export type BriefDeps = {
  now: () => number
  upsertUser: (input: {
    tgUserId: number
    tgUsername?: string | null
    firstName?: string | null
    langCode?: string | null
  }) => Promise<UserRow>
  recordConsent: (userId: number) => Promise<void>
  startSession: (userId: number) => Promise<number>
  finish: (input: FinishBriefInput) => Promise<FinishBriefResult | null>
}

function isChoiceStep(step: BriefStep): step is BriefChoiceStep {
  return step in BRIEF_QUESTIONS
}

function userInput(ctx: MyContext) {
  const from = ctx.from!
  return {
    tgUserId: from.id,
    tgUsername: from.username ?? null,
    firstName: from.first_name ?? null,
    langCode: from.language_code ?? null,
  }
}

function consentKeyboard(): InlineKeyboard {
  return new InlineKeyboard().text(BRIEF_BTN_CONSENT, CB_CONSENT).row().text(BRIEF_BTN_DECLINE, CB_DECLINE)
}

function finalKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text(BRIEF_BTN_PDF, CB_REVEAL_PDF)
    .row()
    .url(BRIEF_BTN_PRICES, `${siteConfig.url}/prices`)
    .row()
    .url(BRIEF_BTN_WRITE, `tg://user?id=${process.env.TG_ADMIN_USER_ID ?? '0'}`)
}

// Ставится перед новым квизом. Старая кнопка начала (она жива в FAQ и в старых сообщениях чата)
// открывает новый квиз. Кнопке ответа из старого квиза отвечаем коротко: обработчика у неё больше нет.
export function legacyQuizRedirect(): Middleware<MyContext> {
  return async (ctx, next) => {
    const query = ctx.callbackQuery
    if (query?.data !== undefined) {
      if (isLegacyQuizAnswer(query.data)) {
        await ctx.answerCallbackQuery({ text: BRIEF_OLD_QUIZ_ENDED })
        return
      }
      const target = legacyQuizTarget(query.data)
      if (target !== undefined) query.data = target
    }
    await next()
  }
}

export function createBriefComposer(deps: BriefDeps): Composer<MyContext> {
  const composer = new Composer<MyContext>()

  async function sendQuestion(ctx: MyContext, state: BriefState): Promise<void> {
    const step = state.step
    let keyboard: InlineKeyboard | undefined
    if (isChoiceStep(step)) {
      keyboard = new InlineKeyboard()
      const preferred = step === 'service' ? briefServiceFromEntry(ctx.session.entryUtm) : null
      orderedOptions(step, preferred).forEach((option, index) => {
        if (index > 0) keyboard!.row()
        keyboard!.text(option.label, `b:${step}:${option.id}`)
      })
    } else if (step === 'contact') {
      keyboard = new InlineKeyboard().text(BRIEF_BTN_SKIP, 'b:contact:skip')
    }
    await ctx.reply(renderQuestion(step), { parse_mode: 'HTML', reply_markup: keyboard })
  }

  async function finishFlow(ctx: MyContext, state: BriefState): Promise<void> {
    if (!ctx.from) return
    let outcome: FinishBriefResult | null
    let user: UserRow
    try {
      user = await deps.upsertUser(userInput(ctx))
      outcome = await deps.finish({ user, state, entry: ctx.session.entryUtm, api: ctx.api })
    } catch (err) {
      // Состояние в сессии остаётся прежним: повторная отправка последнего ответа сработает.
      console.error('[brief] finish failed:', err)
      await ctx.reply(ERROR_GENERIC)
      return
    }
    ctx.session.brief = undefined
    if (outcome === null) return // сессию уже завершил параллельный запрос
    ctx.session.userId = user.id
    await ctx.reply(
      renderFinal({ firstName: ctx.from.first_name, answers: toAnswers(state), promo: outcome.promo }),
      { parse_mode: 'HTML', reply_markup: finalKeyboard(), link_preview_options: { is_disabled: true } }
    )
  }

  async function proceed(ctx: MyContext, result: { state: BriefState; done: boolean }): Promise<void> {
    if (result.done) {
      await finishFlow(ctx, result.state)
      return
    }
    ctx.session.brief = result.state
    await sendQuestion(ctx, result.state)
  }

  async function beginQuiz(ctx: MyContext, user: UserRow): Promise<void> {
    const sessionId = await deps.startSession(user.id)
    ctx.session.userId = user.id
    ctx.session.brief = startBrief(sessionId, deps.now())
    await sendQuestion(ctx, ctx.session.brief)
  }

  // Без согласия на обработку данных квиз не начинается: сначала спрашиваем его.
  composer.callbackQuery(CB_BRIEF_START, async (ctx) => {
    await ctx.answerCallbackQuery()
    if (!ctx.from) return
    const user = await deps.upsertUser(userInput(ctx))
    if (user.privacyConsentAt) {
      await beginQuiz(ctx, user)
      return
    }
    ctx.session.userId = user.id
    await ctx.reply(BRIEF_CONSENT(siteConfig.url), {
      parse_mode: 'HTML',
      reply_markup: consentKeyboard(),
      link_preview_options: { is_disabled: true },
    })
  })

  composer.callbackQuery(CB_CONSENT, async (ctx) => {
    await ctx.answerCallbackQuery()
    if (!ctx.from) return
    await ctx.editMessageReplyMarkup().catch(() => undefined) // убрать кнопки согласия
    const user = await deps.upsertUser(userInput(ctx))
    if (!user.privacyConsentAt) await deps.recordConsent(user.id)
    // Повторное нажатие не начинает второй квиз, пока первый идёт.
    if (ctx.session.brief && !isExpired(ctx.session.brief, deps.now())) return
    await beginQuiz(ctx, user)
  })

  composer.callbackQuery(CB_DECLINE, async (ctx) => {
    await ctx.answerCallbackQuery()
    await ctx.editMessageReplyMarkup().catch(() => undefined)
    await ctx.reply(BRIEF_DECLINED)
  })

  composer.callbackQuery(CB_ANSWER, async (ctx) => {
    const state = ctx.session.brief
    const now = deps.now()
    if (state && isExpired(state, now)) ctx.session.brief = undefined
    const [, step, value] = ctx.match as RegExpMatchArray
    if (!state || isExpired(state, now) || step !== state.step) {
      await ctx.answerCallbackQuery({ text: BRIEF_STALE })
      return
    }
    const input: BriefInput =
      value === 'skip' && step === 'contact' ? { kind: 'skip' } : { kind: 'choice', optionId: value }
    const result = advance(state, input, now)
    if (!result.ok) {
      await ctx.answerCallbackQuery({ text: BRIEF_STALE })
      return
    }
    await ctx.answerCallbackQuery()
    await ctx.editMessageReplyMarkup().catch(() => undefined) // убрать кнопки у отвеченного вопроса
    await proceed(ctx, result)
  })

  // Любое сообщение при живой анкете. Команды и всё, что не относится к квизу, идёт дальше.
  composer.on('message', async (ctx, next) => {
    const state = ctx.session.brief
    if (!state) return next()
    if (isExpired(state, deps.now())) {
      ctx.session.brief = undefined
      return next()
    }
    const text = ctx.message.text
    if (text !== undefined && text.startsWith('/')) return next()

    if (isChoiceStep(state.step)) {
      await ctx.reply(BRIEF_USE_BUTTONS)
      await sendQuestion(ctx, state)
      return
    }
    if (text === undefined) {
      await ctx.reply(BRIEF_TEXT_ONLY)
      return
    }
    const result = advance(state, { kind: 'text', text }, deps.now())
    if (!result.ok) {
      if (result.reason === 'too_short') await ctx.reply(BRIEF_TOO_SHORT)
      return
    }
    await proceed(ctx, result)
  })

  return composer
}
