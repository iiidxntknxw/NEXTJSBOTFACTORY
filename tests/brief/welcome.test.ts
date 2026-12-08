import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BRIEF_BTN_FAQ, BRIEF_BTN_START } from '../../bot/copy/brief'
import { CB_BRIEF_START } from '../../bot/flows/legacy-quiz'
import { welcomeButtons } from '../../bot/flows/welcome'

test('welcome: everyone sees the new quiz and the question button, and no old quiz', () => {
  assert.deepEqual(welcomeButtons(), [
    { text: BRIEF_BTN_START, callback: CB_BRIEF_START },
    { text: BRIEF_BTN_FAQ, callback: 'flow:faq:menu' },
  ])
})

test('welcome: the new quiz callback is the one the composer listens to', () => {
  assert.equal(CB_BRIEF_START, 'flow:brief:start')
})
