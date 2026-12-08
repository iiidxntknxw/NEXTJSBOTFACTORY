// Кнопка нового квиза и старые кнопки, которые ещё живы в чатах и в FAQ.
export const CB_BRIEF_START = 'flow:brief:start'

const LEGACY_QUIZ_START = 'flow:quiz:start'
const LEGACY_QUIZ_ANSWER = /^q:\d+:/

// Старая кнопка начала квиза открывает новый квиз.
export function legacyQuizTarget(data: string | undefined): string | undefined {
  return data === LEGACY_QUIZ_START ? CB_BRIEF_START : data
}

// Кнопка ответа из старого квиза: самого квиза больше нет, ответ принять некому.
export function isLegacyQuizAnswer(data: string | undefined): boolean {
  return data !== undefined && LEGACY_QUIZ_ANSWER.test(data)
}
