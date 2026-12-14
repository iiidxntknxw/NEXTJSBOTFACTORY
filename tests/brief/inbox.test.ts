import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { BriefDeps } from '../../bot/composers/brief'
import { createInboxComposer } from '../../bot/composers/inbox'
import { BRIEF_BTN_START } from '../../bot/copy/brief'
import { INBOX_ACK, INBOX_FAILED } from '../../bot/copy/inbox'
import { siteConfig } from '../../lib/site'
import { callbackUpdate, makeHarness, textUpdate, voiceUpdate } from './helpers'

const UID = 4242
const OWNER = '777'
const HOUR = 60 * 60 * 1000

const unused = async () => {
  throw new Error('not used here')
}
const deps: BriefDeps = { now: Date.now, upsertUser: unused, recordConsent: unused, startSession: unused, finish: unused }

// Сообщение человека → что ушло владельцу и что увидел сам человек.
function setup(options: { owner?: string | undefined; fail?: (method: string) => boolean } = {}) {
  const clock = { t: 1_800_000_000_000 }
  const owner = 'owner' in options ? options.owner : OWNER
  const h = makeHarness(deps, {
    extra: [createInboxComposer({ ownerChatId: () => owner, now: () => clock.t })],
    fail: options.fail,
  })
  const to = (id: string | number) =>
    h.messages().filter((m) => String((m as unknown as { chat_id: unknown }).chat_id) === String(id))
  return { h, clock, toOwner: () => to(OWNER), toPerson: () => to(UID), copies: () => h.calls.filter((c) => c.method === 'copyMessage') }
}

test('inbox: a plain message reaches the owner and the person gets an answer', async () => {
  const { h, toOwner, toPerson } = setup()
  await h.send(textUpdate(UID, 'Сколько стоит сайт?'))
  assert.equal(toOwner().length, 1)
  const note = toOwner()[0].text
  assert.ok(note.includes('Сколько стоит сайт?'))
  assert.ok(note.includes('Анна') && note.includes('@anna') && note.includes(`tg://user?id=${UID}`))
  assert.deepEqual(toPerson().map((m) => m.text), [INBOX_ACK])
  assert.equal(toPerson()[0].reply_markup!.inline_keyboard[0][0].text, BRIEF_BTN_START)
  assert.deepEqual(h.fellThrough, [])
})

test('inbox: markup typed by the person is shown as text', async () => {
  const { h, toOwner } = setup()
  await h.send(textUpdate(UID, '<b>5 < 7 & 8</b>'))
  assert.ok(toOwner()[0].text.includes('&lt;b&gt;5 &lt; 7 &amp; 8&lt;/b&gt;'))
})

test('inbox: a voice message is copied to the owner', async () => {
  const { h, toOwner, copies, toPerson } = setup()
  await h.send(voiceUpdate(UID))
  assert.equal(toOwner().length, 1)
  assert.equal(copies().length, 1)
  assert.equal(String(copies()[0].payload.chat_id), OWNER)
  assert.equal(copies()[0].payload.from_chat_id, UID)
  assert.equal(toPerson()[0].text, INBOX_ACK)
})

test('inbox: a very long message is copied whole instead of being cut or refused', async () => {
  const { h, toOwner, copies } = setup()
  await h.send(textUpdate(UID, '&'.repeat(4096)))
  assert.equal(copies().length, 1)
  assert.ok(toOwner()[0].text.length < 1000)
})

test('inbox: several messages all reach the owner, the person is answered once an hour', async () => {
  const { h, clock, toOwner, toPerson } = setup()
  await h.send(textUpdate(UID, 'Здравствуйте'))
  clock.t += 5000
  await h.send(textUpdate(UID, 'Нужен сайт'))
  assert.equal(toOwner().length, 2)
  assert.equal(toPerson().length, 1)
  clock.t += HOUR
  await h.send(textUpdate(UID, 'Вы тут?'))
  assert.equal(toOwner().length, 3)
  assert.equal(toPerson().length, 2)
})

test('inbox: when the message cannot be delivered the person is told and gets the contacts', async () => {
  for (const options of [{ owner: undefined }, { fail: (method: string) => method === 'copyMessage' }]) {
    const { h, toPerson } = setup(options)
    await h.send(voiceUpdate(UID))
    assert.deepEqual(toPerson().map((m) => m.text), [INBOX_FAILED(siteConfig.url)])
    assert.ok(toPerson()[0].text.includes('/contact'))
  }
})

test('inbox: commands and buttons are left to the other handlers', async () => {
  const { h, toOwner } = setup()
  await h.send(textUpdate(UID, '/promo'))
  await h.send(callbackUpdate(UID, 'flow:faq:menu'))
  assert.deepEqual(h.fellThrough, ['/promo', 'flow:faq:menu'])
  assert.equal(toOwner().length, 0)
})

test('inbox: messages in groups are ignored', async () => {
  const { h, toOwner } = setup()
  const update = textUpdate(UID, 'всем привет')
  await h.send({ ...update, message: { ...update.message, chat: { id: -100, type: 'group', title: 'Группа' } } })
  assert.equal(toOwner().length, 0)
  assert.equal(h.messages().length, 0)
})

test('inbox: the wording has no dashes', () => {
  for (const text of [INBOX_ACK, INBOX_FAILED(siteConfig.url)]) assert.doesNotMatch(text, /[—–]/)
})
