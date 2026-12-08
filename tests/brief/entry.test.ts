import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  briefServiceFromEntry,
  decodeStartPayload,
  entryPageName,
  entrySourceLabel,
} from '../../bot/flows/entry'
import type { EntryUtm } from '../../bot/types'

const entry = (cluster: string, section: string): EntryUtm => ({ cluster, section, ts: 0 })

// Значения параметра start, которые строит сайт (src/lib/bot-link.ts, задача B1).
const SITE_PAYLOADS: Array<[string, string, string]> = [
  ['eyJjIjoid2IiLCJzIjoicHJpY2luZyJ9', 'wb', 'pricing'],
  ['eyJjIjoiYnQiLCJzIjoicHJpY2luZyJ9', 'bt', 'pricing'],
  ['eyJjIjoicHIiLCJzIjoicHJpY2VzIn0', 'pr', 'prices'],
  ['eyJjIjoiY3QiLCJzIjoiY29udGFjdCJ9', 'ct', 'contact'],
]

test('payload: decodes the strings the site builds', () => {
  for (const [raw, cluster, section] of SITE_PAYLOADS) {
    const got = decodeStartPayload(raw, 1_000_000)
    assert.equal(got.cluster, cluster)
    assert.equal(got.section, section)
    assert.equal(got.ts, 1000)
  }
})

test('payload: garbage and undefined fall back to organic/direct', () => {
  assert.deepEqual(decodeStartPayload(undefined, 2_000), { cluster: 'organic', section: 'direct', ts: 2 })
  assert.deepEqual(decodeStartPayload('%%%not-base64%%%', 2_000), { cluster: 'organic', section: 'direct', ts: 2 })
  const notJson = Buffer.from('hello').toString('base64url')
  assert.equal(decodeStartPayload(notJson, 2_000).cluster, 'organic')
})

test('payload: cluster longer than 24 characters is cut and section to 32', () => {
  const long = Buffer.from(JSON.stringify({ c: 'a'.repeat(40), s: 'b'.repeat(50) })).toString('base64url')
  const got = decodeStartPayload(long)
  assert.equal(got.cluster.length, 24)
  assert.equal(got.section.length, 32)
})

test('payload: explicit timestamp is kept', () => {
  const raw = Buffer.from(JSON.stringify({ c: 'wb', s: 'hero', t: 1234 })).toString('base64url')
  assert.equal(decodeStartPayload(raw).ts, 1234)
})

test('service: codes map to the preselected service', () => {
  assert.equal(briefServiceFromEntry(entry('wb', 'pricing')), 'web')
  assert.equal(briefServiceFromEntry(entry('bt', 'pricing')), 'bot')
  assert.equal(briefServiceFromEntry(entry('ma', 'hero')), 'bot')
  assert.equal(briefServiceFromEntry(entry('ap', 'pricing')), 'app')
  assert.equal(briefServiceFromEntry(entry('cr', 'pricing')), 'crm')
  assert.equal(briefServiceFromEntry(entry('ai', 'pricing')), 'ai')
})

test('service: prices, contacts, organic and missing entry preselect nothing', () => {
  assert.equal(briefServiceFromEntry(entry('pr', 'prices')), null)
  assert.equal(briefServiceFromEntry(entry('ct', 'contact')), null)
  assert.equal(briefServiceFromEntry(entry('organic', 'direct')), null)
  assert.equal(briefServiceFromEntry(undefined), null)
})

test('page name: shown only for services', () => {
  assert.equal(entryPageName(entry('wb', 'pricing')), 'Сайты')
  assert.equal(entryPageName(entry('bt', 'pricing')), 'Боты')
  assert.equal(entryPageName(entry('ma', 'hero')), 'Боты')
  assert.equal(entryPageName(entry('ap', 'pricing')), 'Мобильные приложения')
  assert.equal(entryPageName(entry('cr', 'pricing')), 'CRM')
  assert.equal(entryPageName(entry('ai', 'pricing')), 'Интеграции')
  assert.equal(entryPageName(entry('pr', 'prices')), null)
  assert.equal(entryPageName(undefined), null)
})

test('source label: readable for the owner', () => {
  assert.equal(entrySourceLabel(entry('wb', 'pricing')), 'Сайты, блок стоимости')
  assert.equal(entrySourceLabel(entry('pr', 'prices')), 'страница цен')
  assert.equal(entrySourceLabel(entry('ct', 'contact')), 'страница контактов')
  assert.equal(entrySourceLabel(entry('organic', 'direct')), 'без метки')
  assert.equal(entrySourceLabel(undefined), 'без метки')
  assert.equal(entrySourceLabel(entry('wb', 'hero')), 'Сайты')
  assert.equal(entrySourceLabel(entry('lm', 'hero')), 'lm / hero')
})
