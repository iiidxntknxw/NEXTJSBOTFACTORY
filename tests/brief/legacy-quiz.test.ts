import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CB_BRIEF_START, isLegacyQuizAnswer, legacyQuizTarget } from '../../bot/flows/legacy-quiz'

test('legacy quiz: the old start button, still alive in chats and the FAQ, leads to the new quiz', () => {
  assert.equal(legacyQuizTarget('flow:quiz:start'), CB_BRIEF_START)
})

test('legacy quiz: every other button is left as it is', () => {
  assert.equal(legacyQuizTarget('flow:faq:menu'), 'flow:faq:menu')
  assert.equal(legacyQuizTarget('b:service:bot'), 'b:service:bot')
  assert.equal(legacyQuizTarget(undefined), undefined)
})

test('legacy quiz: an answer button of the old quiz is recognised, the new ones are not', () => {
  assert.equal(isLegacyQuizAnswer('q:0:leads'), true)
  assert.equal(isLegacyQuizAnswer('q:6:ready'), true)
  assert.equal(isLegacyQuizAnswer('b:service:bot'), false)
  assert.equal(isLegacyQuizAnswer('flow:quiz:start'), false)
  assert.equal(isLegacyQuizAnswer('flow:faq:menu'), false)
  assert.equal(isLegacyQuizAnswer(undefined), false)
})
