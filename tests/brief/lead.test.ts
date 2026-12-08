import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildBriefLead } from '../../bot/flows/brief-lead'
import { scoreBrief } from '../../bot/flows/brief-label'
import { advance, startBrief, toAnswers, type BriefInput, type BriefState } from '../../bot/flows/brief-flow'
import type { BriefPromo } from '../../bot/flows/promo-rule'

const T0 = 1_800_000_000_000
const choice = (optionId: string): BriefInput => ({ kind: 'choice', optionId })
const text = (t: string): BriefInput => ({ kind: 'text', text: t })

function finished(service: string, extra: BriefInput[] = []): BriefState {
  let s = startBrief(5, T0)
  const inputs = [
    choice(service),
    text('Нужен бот для приёма заявок из Telegram'),
    choice('scratch'),
    choice('month'),
    choice('3to7'),
    choice('self'),
    ...extra,
  ]
  for (const i of inputs) {
    const r = advance(s, i, T0 + 1000)
    assert.ok(r.ok, JSON.stringify(r))
    s = r.state
  }
  const last = advance(s, text('ООО Пример'), T0 + 1000)
  assert.ok(last.ok && last.done)
  return last.state
}

const issued: BriefPromo = { kind: 'issued', id: 42, code: 'BF-5OFF-XYZ234', expiresAt: new Date(T0) }
const entry = { cluster: 'bt', section: 'pricing', ts: 0 }

test('lead: cluster follows the chosen service, "unknown" leaves it empty', () => {
  for (const id of ['web', 'bot', 'app', 'crm', 'ai'] as const) {
    assert.equal(buildBriefLead({ userId: 1, state: finished(id), entry, promo: issued }).cluster, id)
  }
  assert.equal(buildBriefLead({ userId: 1, state: finished('unknown'), entry, promo: issued }).cluster, null)
})

test('lead: no score vector, no AI report, status new', () => {
  const lead = buildBriefLead({ userId: 7, state: finished('bot'), entry, promo: issued })
  assert.equal(lead.userId, 7)
  assert.equal(lead.scoreVector, null)
  assert.equal(lead.reportText, null)
  assert.equal(lead.reportSource, null)
  assert.equal(lead.status, 'new')
})

test('lead: source comes from the entry, organic/direct without one', () => {
  const withEntry = buildBriefLead({ userId: 1, state: finished('bot'), entry, promo: issued })
  assert.deepEqual([withEntry.utmCluster, withEntry.utmSection], ['bt', 'pricing'])
  const without = buildBriefLead({ userId: 1, state: finished('bot'), entry: undefined, promo: issued })
  assert.deepEqual([without.utmCluster, without.utmSection], ['organic', 'direct'])
})

test('lead: promocode id is kept for issued and reused codes, empty for used', () => {
  assert.equal(buildBriefLead({ userId: 1, state: finished('bot'), entry, promo: issued }).promocodeId, 42)
  const reused: BriefPromo = { ...issued, kind: 'reused', id: 43 }
  assert.equal(buildBriefLead({ userId: 1, state: finished('bot'), entry, promo: reused }).promocodeId, 43)
  assert.equal(buildBriefLead({ userId: 1, state: finished('bot'), entry, promo: { kind: 'used' } }).promocodeId, null)
})

test('lead: the brief carries the answers, points, label and reasons', () => {
  const state = finished('bot')
  const lead = buildBriefLead({ userId: 1, state, entry, promo: issued })
  const score = scoreBrief(toAnswers(state))
  assert.deepEqual(lead.brief, {
    version: 2,
    service: 'bot',
    task: 'Нужен бот для приёма заявок из Telegram',
    existing: 'scratch',
    deadline: 'month',
    budget: '3to7',
    decider: 'self',
    contactNote: 'ООО Пример',
    points: score.points,
    label: score.label,
    reasons: score.reasons,
  })
  assert.ok(!('deadlineNote' in (lead.brief ?? {})), 'optional keys must be absent, not undefined')
})

test('lead: an incomplete state is rejected', () => {
  assert.throws(() => buildBriefLead({ userId: 1, state: startBrief(1, T0), entry, promo: issued }), /incomplete/)
})
