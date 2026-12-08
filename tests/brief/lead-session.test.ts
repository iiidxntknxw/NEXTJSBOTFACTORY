import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pickSessionForLead } from '../../bot/flows/lead-session'

const session = (id: number, iso: string) => ({ id, startedAt: new Date(iso) })

test('lead session: an old lead keeps its own session even when a newer one exists', () => {
  const oldSession = session(1, '2026-11-01T10:00:00Z')
  const newSession = session(2, '2026-12-08T11:00:00Z')
  const lead = new Date('2026-11-01T10:02:00Z')
  assert.equal(pickSessionForLead([newSession, oldSession], lead)?.id, 1)
})

test('lead session: the latest session started before the lead is chosen', () => {
  const a = session(1, '2026-11-01T10:00:00Z')
  const b = session(2, '2026-11-01T12:00:00Z')
  assert.equal(pickSessionForLead([a, b], new Date('2026-11-01T12:05:00Z'))?.id, 2)
  assert.equal(pickSessionForLead([b, a], new Date('2026-11-01T12:05:00Z'))?.id, 2)
})

test('lead session: nothing started before the lead gives undefined', () => {
  assert.equal(pickSessionForLead([session(1, '2026-12-08T11:00:00Z')], new Date('2026-11-01T10:00:00Z')), undefined)
  assert.equal(pickSessionForLead([], new Date()), undefined)
})

test('lead session: a session started at the exact moment of the lead counts', () => {
  const at = '2026-11-01T10:00:00Z'
  assert.equal(pickSessionForLead([session(1, at)], new Date(at))?.id, 1)
})
