import assert from 'node:assert/strict'
import { test } from 'node:test'
import { briefVisible, isAdminUserId, quizMode } from '../../bot/flows/quiz-mode'

test('mode: only the exact value "all" opens the quiz for everyone', () => {
  assert.equal(quizMode(undefined), 'admin')
  assert.equal(quizMode(''), 'admin')
  assert.equal(quizMode('ALL'), 'admin')
  assert.equal(quizMode('yes'), 'admin')
  assert.equal(quizMode('all'), 'all')
})

test('mode: visibility by mode and role', () => {
  assert.equal(briefVisible('admin', false), false)
  assert.equal(briefVisible('admin', true), true)
  assert.equal(briefVisible('all', false), true)
  assert.equal(briefVisible('all', true), true)
})

test('mode: the admin is recognised by TG_ADMIN_USER_ID, a zero or missing id is nobody', () => {
  assert.equal(isAdminUserId(555, '555'), true)
  assert.equal(isAdminUserId(556, '555'), false)
  assert.equal(isAdminUserId(undefined, '555'), false)
  assert.equal(isAdminUserId(0, '0'), false)
  assert.equal(isAdminUserId(1, undefined), false)
  assert.equal(isAdminUserId(1, 'abc'), false)
})
