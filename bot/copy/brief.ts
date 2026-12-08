// Строки нового квиза: ответы на ошибки ввода и подписи кнопок.
// Правила владельца: без тире, без эмодзи, живо и по-людски.

export const BRIEF_TOO_SHORT =
  'Напишите чуть подробнее, хотя бы одно-два предложения. Так мы сможем подготовиться к разговору.'

export const BRIEF_TEXT_ONLY = 'Пока мы принимаем только текст. Напишите задачу сообщением.'

export const BRIEF_USE_BUTTONS = 'Выберите вариант кнопкой под вопросом.'

export const BRIEF_STALE = 'Этот вопрос уже пройден.'

export const BRIEF_OLD_QUIZ_ENDED = 'Этот квиз обновили. Нажмите /start и пройдите заново.'

export const BRIEF_BTN_START = 'Рассказать о задаче'
export const BRIEF_BTN_FAQ = 'Задать вопрос'
export const BRIEF_BTN_SKIP = 'Пропустить'
export const BRIEF_BTN_PDF = 'Скачать PDF-чеклист'
export const BRIEF_BTN_PRICES = 'Ориентиры по стоимости'
export const BRIEF_BTN_WRITE = 'Написать нам'

export const BRIEF_CONSENT = (siteUrl: string): string =>
  `Перед вопросами нужно ваше согласие.

Мы сохраним ваши ответы и контакт, если вы его оставите, чтобы подготовить предложение и связаться с вами. Копия приходит нам в рабочий чат в Telegram. Данные хранятся, пока вы не отзовёте согласие. Подробности и порядок отзыва в <a href="${siteUrl}/privacy">политике конфиденциальности</a>.

Нажимая «Согласен», вы даёте согласие на обработку этих данных.`

export const BRIEF_BTN_CONSENT = 'Согласен'

export const BRIEF_BTN_DECLINE = 'Не согласен'

export const BRIEF_DECLINED =
  'Хорошо, ничего не сохраняем. Если передумаете, нажмите /start. Написать нам можно и напрямую, контакты есть на сайте.'
