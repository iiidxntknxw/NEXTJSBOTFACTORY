import assert from 'node:assert/strict'
import { test } from 'node:test'
import { siteConfig } from '../../lib/site'
import type { BriefDeps } from '../../bot/composers/brief'
import { ERROR_GENERIC } from '../../bot/copy/ru'
import {
  BRIEF_BTN_PDF,
  BRIEF_BTN_CONSENT,
  BRIEF_BTN_DECLINE,
  BRIEF_BTN_PRICES,
  BRIEF_BTN_SKIP,
  BRIEF_BTN_WRITE,
  BRIEF_CONSENT,
  BRIEF_DECLINED,
  BRIEF_STALE,
  BRIEF_TEXT_ONLY,
  BRIEF_TOO_SHORT,
  BRIEF_USE_BUTTONS,
} from '../../bot/copy/brief'
import { BRIEF_STATE_TTL_MS } from '../../bot/flows/brief-flow'
import type { BriefPromo } from '../../bot/flows/promo-rule'
import type { FinishBriefInput, FinishBriefResult } from '../../bot/services/brief-service'
import { callbackUpdate, makeHarness, textUpdate, voiceUpdate } from './helpers'

const UID = 4242
const TASK = 'Нужен бот, который принимает заявки из Telegram и передаёт их менеджерам'
const issued: BriefPromo = { kind: 'issued', id: 9, code: 'BF-5OFF-ABC234', expiresAt: new Date(2027, 0, 7) }

function setup(
  over: Partial<BriefDeps> = {},
  finishResults: Array<FinishBriefResult | null | Error> = [],
  options: { legacyRedirect?: boolean } = {}
) {
  const clock = { t: 1_800_000_000_000 }
  const finishCalls: FinishBriefInput[] = []
  const startCalls: number[] = []
  const consentCalls: number[] = []
  const consent: { at: Date | null } = { at: new Date() } // по умолчанию клиент уже согласился
  const deps: BriefDeps = {
    now: () => clock.t,
    upsertUser: async (i) => ({
      id: 1,
      tgUserId: i.tgUserId,
      tgUsername: i.tgUsername ?? null,
      firstName: i.firstName ?? null,
      langCode: i.langCode ?? null,
      isBlocked: false,
      unsubscribedAt: null,
      privacyConsentAt: consent.at,
      createdAt: new Date(),
      lastSeenAt: new Date(),
    }),
    recordConsent: async (userId) => {
      consentCalls.push(userId)
      consent.at = new Date()
    },
    startSession: async (userId) => {
      startCalls.push(userId)
      return 99
    },
    finish: async (input) => {
      finishCalls.push(input)
      const next = finishResults.length ? finishResults.shift()! : { leadId: 5, promo: issued }
      if (next instanceof Error) throw next
      return next
    },
    ...over,
  }
  return { h: makeHarness(deps, options), clock, finishCalls, startCalls, consent, consentCalls }
}

async function startAndAnswer(h: ReturnType<typeof makeHarness>, upTo: 'task' | 'contact') {
  await h.send(callbackUpdate(UID, 'flow:brief:start'))
  await h.send(callbackUpdate(UID, 'b:service:bot'))
  await h.send(callbackUpdate(UID, 'b:existing:scratch'))
  await h.send(callbackUpdate(UID, 'b:deadline:month'))
  await h.send(callbackUpdate(UID, 'b:budget:3to7'))
  if (upTo === 'task') return
  await h.send(textUpdate(UID, TASK))
  await h.send(callbackUpdate(UID, 'b:decider:self'))
}

test('composer: happy path creates one lead and shows the final message', async () => {
  const { h, finishCalls } = setup()
  await startAndAnswer(h, 'contact')
  await h.send(textUpdate(UID, 'ООО Пример, +375 29 000 00 00'))

  assert.equal(finishCalls.length, 1)
  assert.deepEqual(finishCalls[0].state.answers, {
    service: 'bot',
    task: TASK,
    existing: 'scratch',
    deadline: 'month',
    budget: '3to7',
    decider: 'self',
    contactNote: 'ООО Пример, +375 29 000 00 00',
  })
  assert.equal(finishCalls[0].user.id, 1)
  assert.equal(finishCalls[0].entry, undefined)

  const last = h.lastMessage()!
  assert.ok(last.text.includes('BF-5OFF-ABC234'))
  const rows = last.reply_markup!.inline_keyboard
  assert.deepEqual(rows.map((r) => r[0].text), [BRIEF_BTN_PDF, BRIEF_BTN_PRICES, BRIEF_BTN_WRITE])
  assert.equal(rows[0][0].callback_data, 'reveal:pdf')
  assert.equal(rows[1][0].url, 'https://botfactory.by/prices')
  assert.ok(rows[2][0].url!.startsWith('tg://user?id='))
  assert.equal((await h.session(UID))?.brief, undefined)
})

test('composer: the first question lists six services, the contact question offers to skip', async () => {
  const { h } = setup()
  await h.send(callbackUpdate(UID, 'flow:brief:start'))
  const first = h.lastMessage()!
  assert.ok(first.text.startsWith('Вопрос 1 из 7'))
  assert.equal(first.reply_markup!.inline_keyboard.length, 6)
  assert.ok(first.reply_markup!.inline_keyboard.every((r) => r[0].callback_data!.startsWith('b:service:')))

  const second = setup()
  await startAndAnswer(second.h, 'contact')
  const contact = second.h.lastMessage()!
  assert.ok(contact.text.startsWith('Вопрос 7 из 7'))
  assert.deepEqual(contact.reply_markup!.inline_keyboard, [[{ text: BRIEF_BTN_SKIP, callback_data: 'b:contact:skip' }]])
})

test('composer: the service from the site entry is offered first', async () => {
  const { h } = setup()
  await h.storage.write(String(UID), { entryUtm: { cluster: 'ap', section: 'pricing', ts: 0 } })
  await h.send(callbackUpdate(UID, 'flow:brief:start'))
  assert.equal(h.lastMessage()!.reply_markup!.inline_keyboard[0][0].callback_data, 'b:service:app')
})

test('composer: a short task keeps the step and gets the hint', async () => {
  const { h } = setup()
  await startAndAnswer(h, 'task')
  await h.send(textUpdate(UID, 'коротко'))
  assert.equal(h.lastMessage()!.text, BRIEF_TOO_SHORT)
  assert.equal((await h.session(UID))?.brief?.step, 'task')
})

test('composer: a voice message at the task step asks for text', async () => {
  const { h } = setup()
  await startAndAnswer(h, 'task')
  await h.send(voiceUpdate(UID))
  assert.equal(h.lastMessage()!.text, BRIEF_TEXT_ONLY)
  assert.deepEqual(h.fellThrough, [])
})

test('composer: text at a choice step points to the buttons and repeats the question', async () => {
  const { h } = setup()
  await h.send(callbackUpdate(UID, 'flow:brief:start'))
  await h.send(textUpdate(UID, 'привет'))
  const [notice, question] = h.messages().slice(-2)
  assert.equal(notice.text, BRIEF_USE_BUTTONS)
  assert.ok(question.text.startsWith('Вопрос 1 из 7'))
})

test('composer: a command during the task step is not recorded as the answer', async () => {
  const { h } = setup()
  await startAndAnswer(h, 'task')
  const before = h.messages().length
  await h.send(textUpdate(UID, '/promo'))
  await h.send(textUpdate(UID, '/start'))
  assert.deepEqual(h.fellThrough, ['/promo', '/start'])
  assert.equal(h.messages().length, before, 'the composer must not reply to commands')
  const brief = (await h.session(UID))?.brief
  assert.equal(brief?.step, 'task')
  assert.equal(brief?.answers.task, undefined)
})

test('composer: stale and repeated buttons are ignored', async () => {
  const { h, finishCalls } = setup()
  await startAndAnswer(h, 'task')
  await h.send(callbackUpdate(UID, 'b:service:web'))
  const answer = h.calls.filter((c) => c.method === 'answerCallbackQuery').at(-1)!
  assert.equal(answer.payload.text, BRIEF_STALE)
  const brief = (await h.session(UID))?.brief
  assert.equal(brief?.step, 'task')
  assert.equal(brief?.answers.service, 'bot')
  assert.equal(finishCalls.length, 0)
})

test('composer: a repeated last answer creates no second lead', async () => {
  const { h, finishCalls } = setup()
  await startAndAnswer(h, 'contact')
  await h.send(textUpdate(UID, 'ООО Пример'))
  const before = h.messages().length
  await h.send(textUpdate(UID, 'ООО Пример'))
  assert.equal(finishCalls.length, 1)
  assert.equal(h.messages().length, before)
  assert.deepEqual(h.fellThrough, ['ООО Пример'])
})

test('composer: when a parallel request already finished (finish returns null) nothing is sent', async () => {
  const { h, finishCalls } = setup({}, [null])
  await startAndAnswer(h, 'contact')
  const before = h.messages().length
  await h.send(textUpdate(UID, 'ООО Пример'))
  assert.equal(finishCalls.length, 1)
  assert.equal(h.messages().length, before)
  assert.equal((await h.session(UID))?.brief, undefined)
})

test('composer: skipping the contact step finishes without a contact note', async () => {
  const { h, finishCalls } = setup()
  await startAndAnswer(h, 'contact')
  await h.send(callbackUpdate(UID, 'b:contact:skip'))
  assert.equal(finishCalls.length, 1)
  assert.equal(finishCalls[0].state.answers.contactNote, undefined)
  assert.ok(h.lastMessage()!.text.includes('BF-5OFF-ABC234'))
})

test('composer: after 24 hours the state is dropped and the text goes on to the next handler', async () => {
  const { h, clock } = setup()
  await startAndAnswer(h, 'task')
  clock.t += BRIEF_STATE_TTL_MS + 1000
  await h.send(textUpdate(UID, TASK))
  assert.deepEqual(h.fellThrough, [TASK])
  assert.equal((await h.session(UID))?.brief, undefined)
})

test('composer: a failure while finishing replies with the error and keeps the answers', async () => {
  const { h, finishCalls } = setup({}, [new Error('database is down')])
  await startAndAnswer(h, 'contact')
  await h.send(textUpdate(UID, 'ООО Пример'))
  assert.equal(h.lastMessage()!.text, ERROR_GENERIC)
  const brief = (await h.session(UID))?.brief
  assert.equal(brief?.step, 'contact')
  assert.equal(brief?.answers.task, TASK)

  await h.send(textUpdate(UID, 'ООО Пример'))
  assert.equal(finishCalls.length, 2)
  assert.ok(h.lastMessage()!.text.includes('BF-5OFF-ABC234'))
})

test('composer: a stale old-quiz start button opens the new quiz instead', async () => {
  const { h, startCalls } = setup({}, [], { legacyRedirect: true })
  await h.send(callbackUpdate(UID, 'flow:quiz:start'))
  assert.equal(startCalls.length, 1)
  assert.ok(h.lastMessage()!.text.startsWith('Вопрос 1 из 7'))
  assert.deepEqual(h.fellThrough, [])
})

test('composer: an answer button of the old quiz gets a short note and goes no further', async () => {
  const { h, startCalls } = setup({}, [], { legacyRedirect: true })
  await h.send(callbackUpdate(UID, 'q:2:medium'))
  const answer = h.calls.find((c) => c.method === 'answerCallbackQuery')
  assert.match(String(answer?.payload.text), /\/start/)
  assert.equal(startCalls.length, 0)
  assert.equal(h.messages().length, 0)
  assert.deepEqual(h.fellThrough, [])
})

test('composer: the quiz is open to everyone', async () => {
  const { h, startCalls } = setup()
  await h.send(callbackUpdate(UID, 'flow:brief:start'))
  assert.equal(startCalls.length, 1)
  assert.ok(h.lastMessage()!.text.startsWith('Вопрос 1 из 7'))
})

test('consent: a person who has not agreed yet gets the consent message with the policy link, nothing starts', async () => {
  const { h, startCalls, consent, consentCalls } = setup()
  consent.at = null
  await h.send(callbackUpdate(UID, 'flow:brief:start'))
  const message = h.lastMessage()!
  assert.ok(message.text.includes(`${siteConfig.url}/privacy`))
  assert.ok(message.text.includes('Согласен'))
  assert.deepEqual(
    message.reply_markup!.inline_keyboard.flat().map((b) => b.callback_data),
    ['flow:brief:consent', 'flow:brief:decline']
  )
  assert.equal(startCalls.length, 0)
  assert.equal(consentCalls.length, 0)
})

test('consent: agreeing records it once and opens the first question', async () => {
  const { h, startCalls, consent, consentCalls } = setup()
  consent.at = null
  await h.send(callbackUpdate(UID, 'flow:brief:consent'))
  assert.deepEqual(consentCalls, [1])
  assert.equal(startCalls.length, 1)
  assert.ok(h.lastMessage()!.text.startsWith('Вопрос 1 из 7'))
})

test('consent: pressing the agree button again records nothing new and starts no second session', async () => {
  const { h, consent, consentCalls, startCalls } = setup()
  consent.at = null
  await h.send(callbackUpdate(UID, 'flow:brief:consent'))
  await h.send(callbackUpdate(UID, 'flow:brief:consent'))
  assert.equal(consentCalls.length, 1)
  assert.equal(startCalls.length, 1)
})

test('consent: someone who agreed earlier goes straight to the questions, no second ask', async () => {
  const { h, startCalls, consentCalls } = setup()
  await h.send(callbackUpdate(UID, 'flow:brief:start'))
  assert.equal(startCalls.length, 1)
  assert.equal(consentCalls.length, 0)
  assert.ok(h.lastMessage()!.text.startsWith('Вопрос 1 из 7'))
  assert.ok(!h.messages().some((m) => m.text.includes('Согласен')))
})

test('consent: declining starts nothing, records nothing and says how to come back', async () => {
  const { h, startCalls, consent, consentCalls } = setup()
  consent.at = null
  await h.send(callbackUpdate(UID, 'flow:brief:decline'))
  assert.equal(startCalls.length, 0)
  assert.equal(consentCalls.length, 0)
  assert.match(h.lastMessage()!.text, /\/start/)
})

test('consent: the wording has no dashes', () => {
  for (const text of [BRIEF_CONSENT(siteConfig.url), BRIEF_BTN_CONSENT, BRIEF_BTN_DECLINE, BRIEF_DECLINED]) {
    assert.doesNotMatch(text, /[—–]/)
  }
})

test('composer: a task sent in two messages does not end up in the contact field', async () => {
  const { h, finishCalls } = setup()
  await startAndAnswer(h, 'task')
  await h.send(textUpdate(UID, TASK))
  await h.send(textUpdate(UID, 'И ещё нужна выгрузка в 1С, телефон не указываю'))
  const brief = (await h.session(UID))?.brief
  assert.equal(brief?.step, 'decider')
  assert.equal(brief?.answers.contactNote, undefined)
  assert.equal(finishCalls.length, 0)
})
