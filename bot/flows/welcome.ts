import { BRIEF_BTN_FAQ, BRIEF_BTN_START } from '../copy/brief'
import { CB_BRIEF_START } from './legacy-quiz'

export type WelcomeButton = { text: string; callback: string }

const FAQ_CALLBACK = 'flow:faq:menu'

// Кнопки приветствия, каждая в своей строке.
export function welcomeButtons(): WelcomeButton[] {
  return [
    { text: BRIEF_BTN_START, callback: CB_BRIEF_START },
    { text: BRIEF_BTN_FAQ, callback: FAQ_CALLBACK },
  ]
}
