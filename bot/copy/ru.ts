import 'server-only'

// ВСЕ user-facing строки бота. Правится без перекомпиляции логики.

export const PROMOCODE_LINE = (code: string, validUntil: string): string =>
  `🎟 Ваш промокод: \`${code}\`\nДействует до ${validUntil}. После — общий прайс.`

export const PROMOCODE_REGEN_SUCCESS = (code: string, validUntil: string): string =>
  `🎟 Новый промокод выпущен: \`${code}\`\nДействует до ${validUntil}.`

export const PROMOCODE_NOT_FOUND = 'Промокод не найден.'

export const PROMOCODE_REDEEMED_BY = (note: string): string => `Промокод погашен. Заметка: ${note}`

export const PROMO_HINT_NO_CODE =
  'Промокод выдаётся тем, кто рассказал нам о задаче. Нажмите /start и ответьте на вопросы.'

export const PROMO_USED = 'Скидку по промокоду вы уже получили, поэтому новый код мы не выдаём.'

export const PDF_CAPTION =
  'Чеклист запуска цифрового продукта — структурированный гайд от BOT FACTORY.'

export const FAQ_MENU_HEADER =
  'Выберите готовый ответ или напишите свой вопрос прямо сюда. Мы прочитаем и ответим.'

export const FAQ_FOOTER_CTA = '_Готовы перейти к делу?_'

export const UNKNOWN_COMMAND =
  'Не понял команду. Напишите /start чтобы вернуться к началу.'

export const ERROR_GENERIC =
  'Что-то пошло не так. Попробуйте ещё раз через минуту или напишите /start.'

// =====================================================================
// Кнопки
// =====================================================================
export const BTN = {
  faq: '💬 Задать вопрос',
  backToMenu: '← В меню',
  goToQuiz: '🎯 Пройти опрос',
  getPromocode: '🎟 Получить промокод',
  // Админ
  adminConnect: '💬 Связаться',
  adminArchive: '📦 Архив',
  adminRedeem: '✅ Погасить промокод',
} as const
