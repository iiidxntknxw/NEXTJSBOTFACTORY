import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BRIEF_BTN_FAQ, BRIEF_BTN_START } from '../../bot/copy/brief'
import { BTN } from '../../bot/copy/ru'
import { CB_BRIEF_START } from '../../bot/flows/quiz-mode'
import { welcomeButtons } from '../../bot/flows/welcome'

const OLD_QUIZ = { text: BTN.startQuiz, callback: 'flow:quiz:start' }
const FAQ_OLD = { text: BTN.faq, callback: 'flow:faq:menu' }
const NEW_QUIZ = { text: BRIEF_BTN_START, callback: CB_BRIEF_START }
const FAQ_NEW = { text: BRIEF_BTN_FAQ, callback: 'flow:faq:menu' }

test('welcome: in admin mode an ordinary user sees only the old quiz, exactly as before', () => {
  assert.deepEqual(welcomeButtons('admin', false), [OLD_QUIZ, FAQ_OLD])
})

test('welcome: in admin mode the owner sees the new quiz first and the old one below', () => {
  assert.deepEqual(welcomeButtons('admin', true), [NEW_QUIZ, OLD_QUIZ, FAQ_NEW])
})

test('welcome: in "all" mode everyone sees the new quiz and no old one', () => {
  for (const isAdmin of [false, true]) {
    assert.deepEqual(welcomeButtons('all', isAdmin), [NEW_QUIZ, FAQ_NEW])
  }
})

test('welcome: the new quiz callback is the one the composer listens to', () => {
  assert.equal(CB_BRIEF_START, 'flow:brief:start')
})
