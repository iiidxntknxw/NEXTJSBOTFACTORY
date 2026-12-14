import assert from 'node:assert/strict'
import { test } from 'node:test'
import { siteConfig } from '../../lib/site'
import { BOT_COMMANDS } from '../../bot/commands'
import { BRIEF_OLD_QUIZ_ENDED } from '../../bot/copy/brief'
import { BTN, FAQ_MENU_HEADER } from '../../bot/copy/ru'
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
  for (const id of ['price', 'guarantee', 'examples']) assert.doesNotMatch(answer(id), /[—–]/, id)
})

test('faq: work examples lead to the cases on the site, not to an empty promise', () => {
  assert.ok(answer('examples').includes(`${siteConfig.url}/cases`))
  assert.doesNotMatch(answer('examples'), /NDA|в течение дня/)
})

test('faq: the menu invites to write a question of your own', () => {
  assert.match(FAQ_MENU_HEADER, /напишите/)
})

test('texts: the survey is called one name everywhere', () => {
  const all = [...Object.values(BTN), ...FAQ.map((e) => e.a), BRIEF_OLD_QUIZ_ENDED, ...BOT_COMMANDS.map((c) => c.description)]
  for (const text of all) assert.doesNotMatch(text, /квиз/i, text)
})

test('texts: the promo command does not promise a new code', () => {
  assert.equal(BOT_COMMANDS.find((c) => c.command === 'promo')!.description, 'Мой промокод')
})

test('faq: every entry still has an id, a question and an answer', () => {
  for (const entry of FAQ) {
    assert.ok(entry.id && entry.q && entry.a, entry.id)
  }
})
