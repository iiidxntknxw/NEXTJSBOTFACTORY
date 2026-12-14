import type { QuizAnswerEntry } from '../db/schema'
import type { BriefAnswers } from './brief-label'
import { BRIEF_QUESTIONS, type BriefChoiceStep, type BriefStep } from './brief-questions'

export const BRIEF_STATE_TTL_MS = 24 * 60 * 60 * 1000
export const TASK_MIN_LENGTH = 15
export const TASK_MAX_LENGTH = 2000
const DEADLINE_NOTE_MAX_LENGTH = 200
const CONTACT_NOTE_MAX_LENGTH = 300

export type BriefState = {
  sessionId: number
  startedAt: number
  step: BriefStep
  answers: Partial<BriefAnswers>
}

export type BriefInput =
  | { kind: 'choice'; optionId: string }
  | { kind: 'text'; text: string }
  | { kind: 'skip' }

export type BriefFailure = 'wrong_input' | 'unknown_option' | 'too_short' | 'cannot_skip' | 'expired'

export type BriefResult =
  | { ok: true; state: BriefState; done: boolean }
  | { ok: false; reason: BriefFailure }

// Поле в BriefAnswers, куда ложится ответ на шаг.
const ANSWER_KEY: Record<BriefStep, keyof BriefAnswers> = {
  service: 'service',
  task: 'task',
  existing: 'existing',
  deadline: 'deadline',
  deadlineNote: 'deadlineNote',
  budget: 'budget',
  decider: 'decider',
  contact: 'contactNote',
}

// Обрезка по символам Юникода: разрезанная пополам пара суррогатов (эмодзи на границе)
// не принимается Postgres в jsonb.
function cutChars(s: string, limit: number): string {
  const chars = Array.from(s)
  return chars.length > limit ? chars.slice(0, limit).join('') : s
}

export function startBrief(sessionId: number, nowMs: number): BriefState {
  return { sessionId, startedAt: nowMs, step: 'service', answers: {} }
}

export function isExpired(state: BriefState, nowMs: number): boolean {
  return nowMs - state.startedAt >= BRIEF_STATE_TTL_MS
}

function isChoiceStep(step: BriefStep): step is BriefChoiceStep {
  return step in BRIEF_QUESTIONS
}

// Следующий шаг; null после последнего.
function nextStep(step: BriefStep, answers: Partial<BriefAnswers>): BriefStep | null {
  switch (step) {
    case 'service':
      return 'existing'
    case 'existing':
      return 'deadline'
    case 'deadline':
      return answers.deadline === 'date' ? 'deadlineNote' : 'budget'
    case 'deadlineNote':
      return 'budget'
    // Описание задачи идёт после лёгких вопросов с кнопками. Сразу за ним снова кнопки:
    // иначе второе сообщение с описанием записалось бы в контакт.
    case 'budget':
      return 'task'
    case 'task':
      return 'decider'
    case 'decider':
      return 'contact'
    case 'contact':
      return null
  }
}

function accept(state: BriefState, value: string | undefined): BriefResult {
  const answers = { ...state.answers }
  if (value === undefined) delete answers[ANSWER_KEY[state.step]]
  else (answers as Record<string, string>)[ANSWER_KEY[state.step]] = value
  const next = nextStep(state.step, answers)
  return {
    ok: true,
    state: { ...state, answers, step: next ?? state.step },
    done: next === null,
  }
}

export function advance(state: BriefState, input: BriefInput, nowMs: number): BriefResult {
  if (isExpired(state, nowMs)) return { ok: false, reason: 'expired' }

  if (isChoiceStep(state.step)) {
    if (input.kind === 'skip') return { ok: false, reason: 'cannot_skip' }
    if (input.kind !== 'choice') return { ok: false, reason: 'wrong_input' }
    const known = BRIEF_QUESTIONS[state.step].options.some((o) => o.id === input.optionId)
    if (!known) return { ok: false, reason: 'unknown_option' }
    return accept(state, input.optionId)
  }

  // Текстовые шаги: task, deadlineNote, contact.
  if (input.kind === 'choice') return { ok: false, reason: 'wrong_input' }
  if (input.kind === 'skip') {
    return state.step === 'contact' ? accept(state, undefined) : { ok: false, reason: 'cannot_skip' }
  }
  // NUL не принимает jsonb в Postgres: запись сессии с ним падала бы на каждом апдейте.
  const value = input.text.replace(/\u0000/g, '').trim()
  if (state.step === 'task') {
    if (value.length < TASK_MIN_LENGTH) return { ok: false, reason: 'too_short' }
    return accept(state, cutChars(value, TASK_MAX_LENGTH))
  }
  if (value.length === 0) return { ok: false, reason: 'too_short' }
  const limit = state.step === 'deadlineNote' ? DEADLINE_NOTE_MAX_LENGTH : CONTACT_NOTE_MAX_LENGTH
  return accept(state, cutChars(value, limit))
}

export function toAnswers(state: BriefState): BriefAnswers {
  const a = state.answers
  for (const key of ['service', 'task', 'existing', 'deadline', 'budget', 'decider'] as const) {
    if (a[key] === undefined) throw new Error(`brief answers incomplete: missing ${key}`)
  }
  return a as BriefAnswers
}

// Запись ответов для quiz_sessions: выбор хранится как id варианта, текст как answerId 'text'.
export function toQuizEntries(state: BriefState): QuizAnswerEntry[] {
  const a = state.answers
  const entries: QuizAnswerEntry[] = []
  const choice = (questionId: BriefChoiceStep) => {
    const answerId = a[questionId]
    if (answerId !== undefined) entries.push({ questionId, answerId })
  }
  const textEntry = (questionId: string, value: string | undefined) => {
    if (value !== undefined) entries.push({ questionId, answerId: 'text', text: value })
  }
  choice('service')
  textEntry('task', a.task)
  choice('existing')
  choice('deadline')
  textEntry('deadlineNote', a.deadlineNote)
  choice('budget')
  choice('decider')
  textEntry('contact', a.contactNote)
  return entries
}
