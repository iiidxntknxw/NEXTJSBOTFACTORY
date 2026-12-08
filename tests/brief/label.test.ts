import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  BRIEF_QUESTIONS,
  BRIEF_TEXT_PROMPTS,
  BRIEF_TOTAL_STEPS,
  orderedOptions,
  stepNumber,
  type BriefChoiceStep,
} from '../../bot/flows/brief-questions'
import { BRIEF_LABEL_RU, scoreBrief, type BriefAnswers } from '../../bot/flows/brief-label'

const base: BriefAnswers = {
  service: 'bot',
  task: 'x'.repeat(20),
  existing: 'scratch',
  deadline: 'none',
  budget: 'tbd',
  decider: 'other',
}
const answers = (over: Partial<BriefAnswers>): BriefAnswers => ({ ...base, ...over })

test('label: max answers score 9 and are hot', () => {
  const s = scoreBrief(
    answers({ deadline: 'month', budget: '3to7', decider: 'self', existing: 'stalled', task: 'x'.repeat(150) })
  )
  assert.equal(s.points, 9)
  assert.equal(s.label, 'hot')
})

test('label: boundaries 7 hot, 6 warm, 4 warm, 3 cold, minimum 1 cold', () => {
  const seven = scoreBrief(answers({ deadline: 'month', budget: '3to7', decider: 'boss', existing: 'stalled' }))
  assert.deepEqual([seven.points, seven.label], [7, 'hot'])
  const six = scoreBrief(answers({ deadline: 'month', budget: '3to7', decider: 'boss' }))
  assert.deepEqual([six.points, six.label], [6, 'warm'])
  const four = scoreBrief(answers({ deadline: 'quarter', budget: 'lt3', decider: 'many' }))
  assert.deepEqual([four.points, four.label], [4, 'warm'])
  const three = scoreBrief(answers({ deadline: 'quarter', budget: 'tbd', decider: 'many' }))
  assert.deepEqual([three.points, three.label], [3, 'cold'])
  const min = scoreBrief(answers({}))
  assert.deepEqual([min.points, min.label], [1, 'cold'])
})

test('label: task length counts from 150 characters', () => {
  const short = scoreBrief(answers({ task: 'x'.repeat(149) }))
  const long = scoreBrief(answers({ task: 'x'.repeat(150) }))
  assert.equal(long.points - short.points, 1)
})

test('label: reasons list positives first, then warnings, at most four', () => {
  const good = scoreBrief(answers({ deadline: 'month', budget: '3to7', decider: 'self' }))
  assert.deepEqual(good.reasons, ['срок до месяца', 'бюджет назван', 'решение принимает сам'])

  const weak = scoreBrief(answers({ budget: 'tbd', decider: 'other' }))
  assert.ok(weak.reasons.includes('бюджет не определён'))
  assert.ok(weak.reasons.includes('собирает информацию для другого'))

  const mixed = scoreBrief(answers({ deadline: 'month', budget: 'tbd', decider: 'self' }))
  assert.ok(mixed.reasons.indexOf('срок до месяца') < mixed.reasons.indexOf('бюджет не определён'))
  assert.ok(mixed.reasons.indexOf('решение принимает сам') < mixed.reasons.indexOf('бюджет не определён'))

  const crowded = scoreBrief(
    answers({ deadline: 'month', existing: 'stalled', task: 'x'.repeat(150), budget: 'tbd', decider: 'other' })
  )
  assert.equal(crowded.reasons.length, 4)
  assert.deepEqual(crowded.reasons.slice(0, 3), [
    'срок до месяца',
    'прошлый подрядчик не довёл проект',
    'подробно описал задачу',
  ])
})

test('label: names in Russian', () => {
  assert.deepEqual(BRIEF_LABEL_RU, { hot: 'Горячий', warm: 'Тёплый', cold: 'Холодный' })
})

test('questions: option ids are unique and callback payloads fit 64 bytes', () => {
  for (const [step, q] of Object.entries(BRIEF_QUESTIONS)) {
    const ids = q.options.map((o) => o.id)
    assert.equal(new Set(ids).size, ids.length, `duplicate id in ${step}`)
    for (const id of ids) {
      assert.ok(Buffer.byteLength(`b:${step}:${id}`) <= 64, `payload too long: b:${step}:${id}`)
    }
  }
  assert.ok(Buffer.byteLength('b:budget:7to15') <= 64)
})

test('questions: ids and points match the spec', () => {
  const pts = (step: BriefChoiceStep) => Object.fromEntries(BRIEF_QUESTIONS[step].options.map((o) => [o.id, o.points]))
  assert.deepEqual(pts('service'), { web: 0, bot: 0, app: 0, crm: 0, ai: 0, unknown: 0 })
  assert.deepEqual(pts('existing'), { scratch: 1, rework: 1, connect: 1, stalled: 2 })
  assert.deepEqual(pts('deadline'), { month: 2, quarter: 1, none: 0, date: 2 })
  assert.deepEqual(pts('budget'), { lt3: 1, '3to7': 2, '7to15': 2, gt15: 2, tbd: 0 })
  assert.deepEqual(pts('decider'), { self: 2, boss: 1, many: 1, other: 0 })
})

test('questions: texts have no dashes and no emoji', () => {
  const texts: string[] = [...Object.values(BRIEF_TEXT_PROMPTS)]
  for (const q of Object.values(BRIEF_QUESTIONS)) {
    texts.push(q.text, ...q.options.map((o) => o.label))
  }
  for (const t of texts) {
    assert.doesNotMatch(t, /[—–]|\p{Extended_Pictographic}/u, `forbidden character in: ${t}`)
  }
})

test('questions: step numbers', () => {
  assert.equal(BRIEF_TOTAL_STEPS, 7)
  const numbers = (['service', 'task', 'existing', 'deadline', 'deadlineNote', 'budget', 'decider', 'contact'] as const).map(stepNumber)
  assert.deepEqual(numbers, [1, 2, 3, 4, 4, 5, 6, 7])
})

test('questions: preferred service goes first, other steps keep their order', () => {
  assert.equal(orderedOptions('service', 'bot')[0].id, 'bot')
  assert.equal(orderedOptions('service', 'bot').length, 6)
  assert.deepEqual(
    orderedOptions('service', null).map((o) => o.id),
    BRIEF_QUESTIONS.service.options.map((o) => o.id)
  )
  assert.deepEqual(
    orderedOptions('budget', 'bot').map((o) => o.id),
    BRIEF_QUESTIONS.budget.options.map((o) => o.id)
  )
})
