import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  BRIEF_STATE_TTL_MS,
  TASK_MAX_LENGTH,
  TASK_MIN_LENGTH,
  advance,
  isExpired,
  startBrief,
  toAnswers,
  toQuizEntries,
  type BriefInput,
  type BriefState,
} from '../../bot/flows/brief-flow'

const T0 = 1_800_000_000_000
const LONG_TASK = 'Нужен бот, который принимает заявки'

// Проходит шаги по очереди и возвращает последнее состояние. Любая ошибка шага роняет тест.
function run(state: BriefState, inputs: BriefInput[], now = T0 + 1000) {
  let current = state
  let done = false
  for (const input of inputs) {
    const r = advance(current, input, now)
    assert.ok(r.ok, `step ${current.step} rejected: ${JSON.stringify(r)}`)
    current = r.state
    done = r.done
  }
  return { state: current, done }
}
const choice = (optionId: string): BriefInput => ({ kind: 'choice', optionId })
const text = (t: string): BriefInput => ({ kind: 'text', text: t })

test('flow: full pass reaches done only after contact', () => {
  let s = startBrief(77, T0)
  assert.equal(s.step, 'service')
  assert.equal(s.sessionId, 77)
  const steps: Array<[BriefInput, string]> = [
    [choice('bot'), 'task'],
    [text(LONG_TASK), 'existing'],
    [choice('scratch'), 'deadline'],
    [choice('month'), 'budget'],
    [choice('3to7'), 'decider'],
    [choice('self'), 'contact'],
  ]
  for (const [input, expectedNext] of steps) {
    const r = advance(s, input, T0 + 1000)
    assert.ok(r.ok && !r.done)
    s = r.state
    assert.equal(s.step, expectedNext)
  }
  const last = advance(s, text('ООО Пример, +375 29 000 00 00'), T0 + 1000)
  assert.ok(last.ok && last.done)
  assert.deepEqual(toAnswers(last.state), {
    service: 'bot',
    task: LONG_TASK,
    existing: 'scratch',
    deadline: 'month',
    budget: '3to7',
    decider: 'self',
    contactNote: 'ООО Пример, +375 29 000 00 00',
  })
})

test('flow: "date" inserts the deadline note step, other answers do not', () => {
  const afterTask = run(startBrief(1, T0), [choice('web'), text(LONG_TASK), choice('rework')]).state
  const date = advance(afterTask, choice('date'), T0 + 1000)
  assert.ok(date.ok)
  assert.equal(date.state.step, 'deadlineNote')
  const note = advance(date.state, text('  к 1 марта, выставка  '), T0 + 1000)
  assert.ok(note.ok)
  assert.equal(note.state.step, 'budget')
  assert.equal(note.state.answers.deadlineNote, 'к 1 марта, выставка')

  const quarter = advance(afterTask, choice('quarter'), T0 + 1000)
  assert.ok(quarter.ok)
  assert.equal(quarter.state.step, 'budget')
})

test('flow: task shorter than the minimum after trim is too_short and keeps the step', () => {
  const atTask = run(startBrief(1, T0), [choice('bot')]).state
  const short = advance(atTask, text('  ' + 'x'.repeat(TASK_MIN_LENGTH - 1) + '  '), T0 + 1000)
  assert.deepEqual(short, { ok: false, reason: 'too_short' })
  assert.equal(atTask.step, 'task')
  const exact = advance(atTask, text(' ' + 'x'.repeat(TASK_MIN_LENGTH) + ' '), T0 + 1000)
  assert.ok(exact.ok)
  assert.equal(exact.state.step, 'existing')
})

test('flow: long texts are cut to their limits', () => {
  const atTask = run(startBrief(1, T0), [choice('bot')]).state
  const task = advance(atTask, text('x'.repeat(TASK_MAX_LENGTH + 500)), T0 + 1000)
  assert.ok(task.ok)
  assert.equal(task.state.answers.task?.length, TASK_MAX_LENGTH)

  const atNote = run(atTask, [text(LONG_TASK), choice('scratch'), choice('date')]).state
  const note = advance(atNote, text('d'.repeat(500)), T0 + 1000)
  assert.ok(note.ok)
  assert.equal(note.state.answers.deadlineNote?.length, 200)

  const atContact = run(atTask, [text(LONG_TASK), choice('scratch'), choice('month'), choice('lt3'), choice('boss')]).state
  const contact = advance(atContact, text('c'.repeat(800)), T0 + 1000)
  assert.ok(contact.ok && contact.done)
  assert.equal(contact.state.answers.contactNote?.length, 300)
})

test('flow: cutting a long text never splits a surrogate pair', () => {
  const atTask = run(startBrief(1, T0), [choice('bot')]).state
  // Эмодзи стоит на границе 2000 знаков: обрезка по UTF-16 оставила бы половину пары,
  // а Postgres не принимает такой обрывок в jsonb.
  const r = advance(atTask, text('я'.repeat(TASK_MAX_LENGTH - 1) + '😀' + 'хвост'), T0 + 1000)
  assert.ok(r.ok)
  const saved = r.state.answers.task as string
  assert.equal(Array.from(saved).length, TASK_MAX_LENGTH)
  assert.doesNotMatch(saved, /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/)
})

test('flow: NUL characters are removed, Postgres jsonb rejects them', () => {
  const atTask = run(startBrief(1, T0), [choice('bot')]).state
  const r = advance(atTask, text('Нужен бот\u0000 для заявок\u0000'), T0 + 1000)
  assert.ok(r.ok)
  assert.equal(r.state.answers.task, 'Нужен бот для заявок')
  assert.deepEqual(advance(atTask, text('\u0000'.repeat(40)), T0 + 1000), { ok: false, reason: 'too_short' })
})

test('flow: skip works on contact and is cannot_skip elsewhere', () => {
  const atContact = run(startBrief(1, T0), [
    choice('bot'), text(LONG_TASK), choice('scratch'), choice('month'), choice('3to7'), choice('self'),
  ]).state
  const skipped = advance(atContact, { kind: 'skip' }, T0 + 1000)
  assert.ok(skipped.ok && skipped.done)
  assert.equal(skipped.state.answers.contactNote, undefined)
  assert.equal(toAnswers(skipped.state).contactNote, undefined)

  const atBudget = run(startBrief(1, T0), [choice('bot'), text(LONG_TASK), choice('scratch'), choice('month')]).state
  assert.deepEqual(advance(atBudget, { kind: 'skip' }, T0 + 1000), { ok: false, reason: 'cannot_skip' })
  assert.deepEqual(advance(startBrief(1, T0), { kind: 'skip' }, T0 + 1000), { ok: false, reason: 'cannot_skip' })
  const atTask = run(startBrief(1, T0), [choice('bot')]).state
  assert.deepEqual(advance(atTask, { kind: 'skip' }, T0 + 1000), { ok: false, reason: 'cannot_skip' })
})

test('flow: wrong kind of input and unknown option', () => {
  const start = startBrief(1, T0)
  assert.deepEqual(advance(start, text('привет'), T0 + 1000), { ok: false, reason: 'wrong_input' })
  assert.deepEqual(advance(start, choice('nope'), T0 + 1000), { ok: false, reason: 'unknown_option' })
  const atTask = run(start, [choice('bot')]).state
  assert.deepEqual(advance(atTask, choice('web'), T0 + 1000), { ok: false, reason: 'wrong_input' })
})

test('flow: expiry after 24 hours', () => {
  const s = startBrief(1, T0)
  assert.equal(isExpired(s, T0 + BRIEF_STATE_TTL_MS - 1), false)
  assert.equal(isExpired(s, T0 + BRIEF_STATE_TTL_MS), true)
  assert.deepEqual(advance(s, choice('bot'), T0 + BRIEF_STATE_TTL_MS), { ok: false, reason: 'expired' })
  assert.deepEqual(advance(s, text('x'.repeat(30)), T0 + BRIEF_STATE_TTL_MS + 5), { ok: false, reason: 'expired' })
})

test('flow: advance does not mutate the state it receives', () => {
  const s = startBrief(1, T0)
  const before = JSON.stringify(s)
  advance(s, choice('bot'), T0 + 1000)
  assert.equal(JSON.stringify(s), before)
})

test('flow: toAnswers throws on an incomplete state', () => {
  assert.throws(() => toAnswers(startBrief(1, T0)), /incomplete/)
})

test('flow: toQuizEntries keeps choices as ids and texts under answerId "text"', () => {
  const done = run(startBrief(1, T0), [
    choice('bot'), text(LONG_TASK), choice('scratch'), choice('date'), text('к 1 марта'),
    choice('3to7'), choice('self'), text('ООО Пример'),
  ]).state
  assert.deepEqual(toQuizEntries(done), [
    { questionId: 'service', answerId: 'bot' },
    { questionId: 'task', answerId: 'text', text: LONG_TASK },
    { questionId: 'existing', answerId: 'scratch' },
    { questionId: 'deadline', answerId: 'date' },
    { questionId: 'deadlineNote', answerId: 'text', text: 'к 1 марта' },
    { questionId: 'budget', answerId: '3to7' },
    { questionId: 'decider', answerId: 'self' },
    { questionId: 'contact', answerId: 'text', text: 'ООО Пример' },
  ])
})
