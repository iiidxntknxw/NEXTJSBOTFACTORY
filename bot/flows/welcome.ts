import { BRIEF_BTN_FAQ, BRIEF_BTN_START } from '../copy/brief'
import { BTN } from '../copy/ru'
import { CB_BRIEF_START, briefVisible, type QuizMode } from './quiz-mode'

export type WelcomeButton = { text: string; callback: string }

const OLD_QUIZ_CALLBACK = 'flow:quiz:start'
const FAQ_CALLBACK = 'flow:faq:menu'

// Кнопки приветствия, каждая в своей строке. Обычный пользователь в режиме 'admin' видит
// ровно то, что видел раньше. Владелец в этом режиме видит новый квиз первым и старый ниже.
// В режиме 'all' старого квиза нет ни у кого.
export function welcomeButtons(mode: QuizMode, isAdmin: boolean): WelcomeButton[] {
  if (!briefVisible(mode, isAdmin)) {
    return [
      { text: BTN.startQuiz, callback: OLD_QUIZ_CALLBACK },
      { text: BTN.faq, callback: FAQ_CALLBACK },
    ]
  }
  const buttons: WelcomeButton[] = [{ text: BRIEF_BTN_START, callback: CB_BRIEF_START }]
  if (mode === 'admin') buttons.push({ text: BTN.startQuiz, callback: OLD_QUIZ_CALLBACK })
  buttons.push({ text: BRIEF_BTN_FAQ, callback: FAQ_CALLBACK })
  return buttons
}
