// Переключатель нового квиза. В режиме 'admin' (по умолчанию) его видит только владелец,
// в режиме 'all' (QUIZ_V2_MODE=all) все.
export type QuizMode = 'admin' | 'all'

// Данные кнопки «Рассказать о задаче»: их слушает композер нового квиза.
export const CB_BRIEF_START = 'flow:brief:start'

export function quizMode(env: string | undefined): QuizMode {
  return env === 'all' ? 'all' : 'admin'
}

// Нулевой, отсутствующий или нечисловой TG_ADMIN_USER_ID не делает админом никого.
export function isAdminUserId(
  id: number | undefined,
  adminEnv: string | undefined = process.env.TG_ADMIN_USER_ID
): boolean {
  const admin = Number(adminEnv ?? '0')
  return id !== undefined && Number.isFinite(admin) && admin > 0 && id === admin
}

const LEGACY_QUIZ_CALLBACK = 'flow:quiz:start'

// В режиме 'all' старой кнопки квиза быть не должно, а она жива в FAQ и в старых сообщениях чата:
// её нажатие открывает новый квиз. В режиме 'admin' данные кнопки не меняются.
export function legacyQuizTarget(data: string | undefined, mode: QuizMode): string | undefined {
  return mode === 'all' && data === LEGACY_QUIZ_CALLBACK ? CB_BRIEF_START : data
}

export function briefVisible(mode: QuizMode, isAdmin: boolean): boolean {
  return mode === 'all' || isAdmin
}
