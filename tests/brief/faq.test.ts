import assert from 'node:assert/strict'
import { test } from 'node:test'
import { siteConfig } from '../../lib/site'
import { FAQ, getFaqEntry } from '../../bot/flows/faq-entries'

const answer = (id: string) => getFaqEntry(id)!.a

test('faq: the price answer sends people to the prices page of the site and keeps no old figures', () => {
  assert.ok(answer('price').includes(`${siteConfig.url}/prices`))
  assert.doesNotMatch(answer('price'), /680|1 ?960/)
})

test('faq: the guarantee is three months, as on the site, and the old two months are gone', () => {
  assert.match(answer('guarantee'), /Три месяца/)
  assert.doesNotMatch(answer('guarantee'), /2 месяца/)
})

test('faq: the changed answers have no dashes', () => {
  for (const id of ['price', 'guarantee']) assert.doesNotMatch(answer(id), /[—–]/, id)
})

test('faq: every entry still has an id, a question and an answer', () => {
  for (const entry of FAQ) {
    assert.ok(entry.id && entry.q && entry.a, entry.id)
  }
})
