// Вопросы нового квиза. Тексты и подписи дословно из спецификации (раздел 7):
// без тире, без эмодзи.

export type BriefServiceId = 'web' | 'bot' | 'app' | 'crm' | 'ai' | 'unknown'
export type BriefChoiceStep = 'service' | 'existing' | 'deadline' | 'budget' | 'decider'
export type BriefTextStep = 'task' | 'deadlineNote' | 'contact'
export type BriefStep = BriefChoiceStep | BriefTextStep

export type BriefOption = { id: string; label: string; points: number }

export const BRIEF_TOTAL_STEPS = 7

export const BRIEF_QUESTIONS: Record<
  BriefChoiceStep,
  { text: string; options: readonly BriefOption[] }
> = {
  service: {
    text: 'Что нужно сделать?',
    options: [
      { id: 'web', label: 'Сайт или интернет-магазин', points: 0 },
      { id: 'bot', label: 'Бот в Telegram, Viber или WhatsApp', points: 0 },
      { id: 'app', label: 'Мобильное приложение', points: 0 },
      { id: 'crm', label: 'CRM под наши процессы', points: 0 },
      { id: 'ai', label: 'Интеграция: ИИ, оплата, 1С, CRM', points: 0 },
      { id: 'unknown', label: 'Пока не знаю', points: 0 },
    ],
  },
  existing: {
    text: 'Что у вас уже есть?',
    options: [
      { id: 'scratch', label: 'Ничего нет, начинаем с нуля', points: 1 },
      { id: 'rework', label: 'Есть работающая система, её нужно доработать', points: 1 },
      { id: 'connect', label: 'Есть система, нужно связать её с другой', points: 1 },
      { id: 'stalled', label: 'Был подрядчик, проект не доведён до конца', points: 2 },
    ],
  },
  deadline: {
    text: 'К какому сроку нужен результат?',
    options: [
      { id: 'month', label: 'В течение месяца', points: 2 },
      { id: 'quarter', label: 'За два или три месяца', points: 1 },
      { id: 'none', label: 'Срока нет, важнее качество', points: 0 },
      { id: 'date', label: 'Есть конкретная дата', points: 2 },
    ],
  },
  budget: {
    text: 'На какой бюджет вы ориентируетесь?',
    options: [
      { id: 'lt3', label: 'Меньше 3 000 BYN', points: 1 },
      { id: '3to7', label: 'Между 3 000 и 7 000 BYN', points: 2 },
      { id: '7to15', label: 'Между 7 000 и 15 000 BYN', points: 2 },
      { id: 'gt15', label: 'Больше 15 000 BYN', points: 2 },
      { id: 'tbd', label: 'Пока не определили', points: 0 },
    ],
  },
  decider: {
    text: 'Кто принимает решение о запуске проекта?',
    options: [
      { id: 'self', label: 'Я сам', points: 2 },
      { id: 'boss', label: 'Согласую с руководством или собственником', points: 1 },
      { id: 'many', label: 'Решение принимают несколько подразделений', points: 1 },
      { id: 'other', label: 'Собираю информацию для другого человека', points: 0 },
    ],
  },
}

export const BRIEF_TEXT_PROMPTS: Record<BriefTextStep, string> = {
  task: 'Опишите задачу своими словами. Что сейчас не получается или чего не хватает? Хватит двух-трёх предложений.',
  deadlineNote: 'Назовите дату или событие, к которому нужно успеть.',
  contact:
    'Как называется ваша компания? Если вам удобнее общаться не в Telegram, напишите телефон или почту. Можно пропустить.',
}

const STEP_NUMBER: Record<BriefStep, number> = {
  service: 1,
  task: 2,
  existing: 3,
  deadline: 4,
  deadlineNote: 4,
  budget: 5,
  decider: 6,
  contact: 7,
}

export function stepNumber(step: BriefStep): number {
  return STEP_NUMBER[step]
}

// Только для шага «service»: вариант, соответствующий странице, с которой пришёл
// человек, ставится первым. Остальные шаги и порядок остальных вариантов не меняются.
export function orderedOptions(
  step: BriefChoiceStep,
  preferred: BriefServiceId | null
): readonly BriefOption[] {
  const options = BRIEF_QUESTIONS[step].options
  if (step !== 'service' || !preferred) return options
  const first = options.find((o) => o.id === preferred)
  if (!first) return options
  return [first, ...options.filter((o) => o.id !== preferred)]
}
