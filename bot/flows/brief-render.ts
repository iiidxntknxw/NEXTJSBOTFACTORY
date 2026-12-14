import type { LeadBrief, UserRow } from '../db/schema'
import type { EntryUtm } from '../types'
import { PROMO_USED } from '../copy/ru'
import { BRIEF_LABEL_RU, type BriefAnswers } from './brief-label'
import {
  BRIEF_QUESTIONS,
  BRIEF_TEXT_PROMPTS,
  BRIEF_TOTAL_STEPS,
  stepNumber,
  type BriefChoiceStep,
  type BriefStep,
} from './brief-questions'
import { entrySourceLabel } from './entry'
import type { BriefPromo } from './promo-rule'

const RECAP_TASK_LENGTH = 200
const ADMIN_MESSAGE_LIMIT = 4000 // запас до лимита Telegram в 4096 знаков
const ADMIN_TASK_MIN_BUDGET = 200
const NAME_BUDGET = 200
const CONTACT_BUDGET = 1500
const DEADLINE_NOTE_BUDGET = 1000

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

// Экранирует по символам и обрезает так, чтобы длина уже экранированного текста не превысила
// limit. Сущность никогда не режется пополам, а пары суррогатов остаются целыми.
function escapeCut(s: string, limit: number): { text: string; cut: boolean } {
  let out = ''
  for (const ch of s) {
    const escaped = escapeHtml(ch)
    if (out.length + escaped.length > limit) return { text: out, cut: true }
    out += escaped
  }
  return { text: out, cut: false }
}

function optionLabel(step: BriefChoiceStep, id: string): string {
  return BRIEF_QUESTIONS[step].options.find((o) => o.id === id)?.label ?? id
}

function deadlineText(a: Pick<BriefAnswers, 'deadline' | 'deadlineNote'>): string {
  const label = optionLabel('deadline', a.deadline)
  return a.deadline === 'date' && a.deadlineNote ? `${label}: ${a.deadlineNote}` : label
}

// ДД.ММ.ГГГГ, как в promocode-service.formatExpiresAt (модуль не тянет базу).
function formatDate(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return `${dd}.${mm}.${d.getFullYear()}`
}

// Минск, UTC+3 без перехода на летнее время.
function formatMinsk(d: Date): string {
  const m = new Date(d.getTime() + 3 * 60 * 60 * 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(m.getUTCDate())}.${pad(m.getUTCMonth() + 1)}.${m.getUTCFullYear()} ${pad(m.getUTCHours())}:${pad(m.getUTCMinutes())} MSK`
}

export function renderWelcome(
  firstName: string | null | undefined,
  pageName: string | null
): string {
  const name = firstName?.trim()
  const greeting = name
    ? `Здравствуйте, ${escapeHtml(name)}. Это бот BOTFACTORY.`
    : 'Здравствуйте. Это бот BOTFACTORY.'
  const page = pageName ? `\nВы смотрели страницу «${escapeHtml(pageName)}».` : ''
  return (
    `${greeting}${page}\n\n` +
    'Расскажите о задаче: что нужно сделать, к какому сроку и на какой бюджет вы ориентируетесь. ' +
    'Мы прочитаем ответы сами и напишем вам. Тем, кто ответил на вопросы, дарим промокод на скидку 5%.\n\n' +
    'Вопросов семь, это займёт около двух минут. Если хотите просто задать вопрос, напишите его сюда.\n\n' +
    'Как мы обращаемся с данными: botfactory.by/privacy'
  )
}

export function renderQuestion(step: BriefStep): string {
  const text = step in BRIEF_QUESTIONS
    ? BRIEF_QUESTIONS[step as BriefChoiceStep].text
    : BRIEF_TEXT_PROMPTS[step as keyof typeof BRIEF_TEXT_PROMPTS]
  return `Вопрос ${stepNumber(step)} из ${BRIEF_TOTAL_STEPS}\n\n<b>${escapeHtml(text)}</b>`
}

export function renderFinal(p: {
  firstName?: string | null
  answers: BriefAnswers
  promo: BriefPromo
}): string {
  const { answers: a, promo } = p
  const name = p.firstName?.trim()
  const thanks = name ? `Спасибо, ${escapeHtml(name)}.` : 'Спасибо.'
  const chars = Array.from(a.task)
  const task =
    chars.length > RECAP_TASK_LENGTH
      ? `${escapeHtml(chars.slice(0, RECAP_TASK_LENGTH).join(''))}…`
      : escapeHtml(a.task)
  const promoBlock =
    promo.kind === 'used'
      ? PROMO_USED
      : `Ваш промокод на скидку 5%: <code>${escapeHtml(promo.code)}</code>\n` +
        `Действует до ${formatDate(promo.expiresAt)}. Назовите его, когда будем обсуждать договор.`
  return [
    `${thanks} Мы получили ваши ответы, прочитаем и напишем вам.`,
    '',
    'Что мы поняли.',
    `Нужно: ${optionLabel('service', a.service)}`,
    `Задача: «${task}»`,
    `Срок: ${escapeHtml(deadlineText(a))}`,
    `Бюджет: ${optionLabel('budget', a.budget)}`,
    '',
    'Ориентиры по стоимости каждой услуги: botfactory.by/prices',
    '',
    promoBlock,
  ].join('\n')
}

type AdminLeadInput = {
  leadId: number
  user: Pick<UserRow, 'tgUserId' | 'tgUsername' | 'firstName'>
  brief: LeadBrief
  promo: BriefPromo
  entry: EntryUtm | undefined
  createdAt: Date
}

export function renderAdminLead(p: AdminLeadInput): string {
  const { leadId, user, brief, promo, entry, createdAt } = p
  const username = user.tgUsername ? `@${escapeHtml(user.tgUsername)}` : 'без username'
  const name = escapeCut(user.firstName ?? 'не указано', NAME_BUDGET).text
  const reasons = brief.reasons.length ? [`Почему: ${brief.reasons.join(', ')}.`] : []
  const contact = brief.contactNote
    ? [`Компания и связь: ${escapeCut(brief.contactNote, CONTACT_BUDGET).text}`]
    : []
  const deadline = escapeCut(deadlineText(brief), DEADLINE_NOTE_BUDGET).text
  const promoLine =
    promo.kind === 'used'
      ? 'Промокод: не выдан, прежний уже использован'
      : `Промокод: <code>${escapeHtml(promo.code)}</code> до ${formatDate(promo.expiresAt)}`

  // Описание задачи получает всё, что осталось от лимита после остальных строк.
  const build = (taskHtml: string, cutNote: string): string =>
    [
      `Новый лид #${leadId}. ${BRIEF_LABEL_RU[brief.label]}`,
      ...reasons,
      '',
      `Контакт: ${username} · <a href="tg://user?id=${user.tgUserId}">открыть чат</a>`,
      `Имя: ${name}`,
      ...contact,
      '',
      `Нужно: ${optionLabel('service', brief.service)}`,
      `Задача: ${taskHtml}${cutNote}`,
      `Что есть: ${optionLabel('existing', brief.existing)}`,
      `Срок: ${deadline}`,
      `Бюджет: ${optionLabel('budget', brief.budget)}`,
      `Решает: ${optionLabel('decider', brief.decider)}`,
      '',
      `Источник: ${escapeHtml(entrySourceLabel(entry))}`,
      promoLine,
      formatMinsk(createdAt),
    ].join('\n')

  const NOTE = '\nПолный текст задачи в Mini App.'
  const rest = build('', NOTE).length
  const budget = Math.max(ADMIN_TASK_MIN_BUDGET, ADMIN_MESSAGE_LIMIT - rest)
  const task = escapeCut(brief.task, budget)
  return build(task.text, task.cut ? NOTE : '')
}

// Строки блока «Заявка» в Mini App: обычный текст, без разметки.
export function briefRows(brief: LeadBrief): Array<{ title: string; value: string }> {
  const rows = [
    { title: 'Нужно', value: optionLabel('service', brief.service) },
    { title: 'Что есть', value: optionLabel('existing', brief.existing) },
    { title: 'Срок', value: deadlineText(brief) },
    { title: 'Бюджет', value: optionLabel('budget', brief.budget) },
    { title: 'Решает', value: optionLabel('decider', brief.decider) },
  ]
  if (brief.contactNote) rows.push({ title: 'Компания и связь', value: brief.contactNote })
  return rows
}
