import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  BRIEF_PROMO_DAYS,
  BRIEF_PROMO_PCT,
  decideBriefPromo,
  type PromoRecord,
} from '../../bot/flows/promo-rule'
import { PROMO_HINT_NO_CODE, PROMO_USED } from '../../bot/copy/ru'

const now = new Date('2026-12-08T12:00:00Z')
const day = 24 * 60 * 60 * 1000
const rec = (id: number, expiresInDays: number, redeemed = false): PromoRecord => ({
  id,
  code: `BF-5OFF-T${id}`,
  redeemedAt: redeemed ? new Date(now.getTime() - day) : null,
  expiresAt: new Date(now.getTime() + expiresInDays * day),
})

test('promo: constants match the spec', () => {
  assert.equal(BRIEF_PROMO_PCT, 5)
  assert.equal(BRIEF_PROMO_DAYS, 30)
})

test('promo: no codes issues a new one', () => {
  assert.deepEqual(decideBriefPromo([], now), { action: 'issue' })
})

test('promo: an active code is reused, the latest expiring one wins', () => {
  const d = decideBriefPromo([rec(1, 3), rec(2, 20), rec(3, -5)], now)
  assert.equal(d.action, 'reuse')
  assert.equal(d.action === 'reuse' && d.id, 2)
  assert.equal(d.action === 'reuse' && d.code, 'BF-5OFF-T2')
})

test('promo: only a redeemed code means used', () => {
  assert.deepEqual(decideBriefPromo([rec(1, 10, true)], now), { action: 'used' })
})

test('promo: expired and unredeemed does not block a new code', () => {
  assert.deepEqual(decideBriefPromo([rec(1, -2)], now), { action: 'issue' })
})

test('promo: active plus redeemed reuses the active one', () => {
  const d = decideBriefPromo([rec(1, -10, true), rec(2, 5)], now)
  assert.equal(d.action, 'reuse')
  assert.equal(d.action === 'reuse' && d.id, 2)
})

test('promo: expired plus redeemed is used', () => {
  assert.deepEqual(decideBriefPromo([rec(1, -10, true), rec(2, -3)], now), { action: 'used' })
})

test('promo: expiring exactly now counts as expired', () => {
  assert.deepEqual(decideBriefPromo([rec(1, 0)], now), { action: 'issue' })
})

test('promo: new copy has the exact text and no dashes', () => {
  assert.equal(
    PROMO_HINT_NO_CODE,
    'Промокод выдаётся тем, кто рассказал нам о задаче. Нажмите /start и ответьте на вопросы.'
  )
  assert.equal(PROMO_USED, 'Скидку по промокоду вы уже получили, поэтому новый код мы не выдаём.')
  for (const t of [PROMO_HINT_NO_CODE, PROMO_USED]) {
    assert.doesNotMatch(t, /[—–]|\p{Extended_Pictographic}/u)
  }
})
