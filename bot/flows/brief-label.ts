import { BRIEF_QUESTIONS, type BriefChoiceStep } from './brief-questions'

export type BriefAnswers = {
  service: string
  task: string
  existing: string
  deadline: string
  deadlineNote?: string
  budget: string
  decider: string
  contactNote?: string
}

export type BriefLabel = 'hot' | 'warm' | 'cold'
export type BriefScore = { points: number; label: BriefLabel; reasons: string[] }

export const BRIEF_LABEL_RU: Record<BriefLabel, string> = {
  hot: 'Горячий',
  warm: 'Тёплый',
  cold: 'Холодный',
}

const LONG_TASK_LENGTH = 150
const HOT_FROM = 7
const WARM_FROM = 4
const MAX_REASONS = 4
const MAX_POSITIVE_REASONS = 3

function pointsOf(step: BriefChoiceStep, optionId: string): number {
  return BRIEF_QUESTIONS[step].options.find((o) => o.id === optionId)?.points ?? 0
}

// Баллы по простым правилам, без ИИ. Пороги стартовые (спецификация, раздел 8).
export function scoreBrief(a: BriefAnswers): BriefScore {
  const deadline = pointsOf('deadline', a.deadline)
  const budget = pointsOf('budget', a.budget)
  const decider = pointsOf('decider', a.decider)
  const existing = pointsOf('existing', a.existing)
  const longTask = a.task.length >= LONG_TASK_LENGTH

  const points = deadline + budget + decider + existing + (longTask ? 1 : 0)
  const label: BriefLabel = points >= HOT_FROM ? 'hot' : points >= WARM_FROM ? 'warm' : 'cold'

  // Положительные причины идут по весомости: срок, бюджет, кто решает, прошлый подрядчик, описание.
  const positives: string[] = []
  if (a.deadline === 'month') positives.push('срок до месяца')
  if (a.deadline === 'date') positives.push('есть конкретная дата')
  if (budget === 2) positives.push('бюджет назван')
  if (a.decider === 'self') positives.push('решение принимает сам')
  if (a.existing === 'stalled') positives.push('прошлый подрядчик не довёл проект')
  if (longTask) positives.push('подробно описал задачу')

  const warnings: string[] = []
  if (a.budget === 'tbd') warnings.push('бюджет не определён')
  if (a.decider === 'other') warnings.push('собирает информацию для другого')
  if (a.deadline === 'none') warnings.push('срока нет')

  const reasons = [...positives.slice(0, MAX_POSITIVE_REASONS), ...warnings].slice(0, MAX_REASONS)
  return { points, label, reasons }
}
