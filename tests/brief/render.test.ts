import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as copy from '../../bot/copy/brief'
import { PROMO_HINT_NO_CODE, PROMO_USED } from '../../bot/copy/ru'
import type { BriefAnswers } from '../../bot/flows/brief-label'
import {
  BRIEF_QUESTIONS,
  BRIEF_TEXT_PROMPTS,
  type BriefStep,
} from '../../bot/flows/brief-questions'
import {
  briefRows,
  escapeHtml,
  renderAdminLead,
  renderFinal,
  renderQuestion,
  renderWelcome,
} from '../../bot/flows/brief-render'
import type { BriefPromo } from '../../bot/flows/promo-rule'
import type { LeadBrief } from '../../bot/db/schema'

const FORBIDDEN = /[—–]|\p{Extended_Pictographic}/u

const issued: BriefPromo = {
  kind: 'issued',
  id: 9,
  code: 'BF-5OFF-ABC234',
  expiresAt: new Date(2027, 0, 7, 12, 0, 0),
}
const used: BriefPromo = { kind: 'used' }

const answers = (over: Partial<BriefAnswers> = {}): BriefAnswers => ({
  service: 'bot',
  task: 'Нужен бот, который принимает заявки из Telegram и передаёт их менеджерам.',
  existing: 'scratch',
  deadline: 'month',
  budget: '3to7',
  decider: 'self',
  contactNote: 'ООО Пример, +375 29 000 00 00',
  ...over,
})

const briefOf = (a: BriefAnswers, over: Partial<LeadBrief> = {}): LeadBrief => ({
  version: 2,
  ...a,
  points: 8,
  label: 'hot',
  reasons: ['срок до месяца', 'бюджет назван', 'решение принимает сам'],
  ...over,
})

const user = { tgUserId: 555, tgUsername: 'anna', firstName: 'Анна' }
const createdAt = new Date('2026-12-08T11:31:00Z')
type TestUser = { tgUserId: number; tgUsername: string | null; firstName: string | null }
const adminOf = (brief: LeadBrief, promo: BriefPromo = issued, u: TestUser = user, entry = { cluster: 'bt', section: 'pricing', ts: 0 }) =>
  renderAdminLead({ leadId: 123, user: u, brief, promo, entry, createdAt })

test('render: no dashes and no emoji anywhere', () => {
  const texts: string[] = [
    renderWelcome(null, null),
    renderWelcome('Анна', 'Боты'),
    renderFinal({ firstName: 'Анна', answers: answers(), promo: issued }),
    renderFinal({ firstName: null, answers: answers({ deadline: 'date', deadlineNote: 'к 1 марта' }), promo: used }),
    adminOf(briefOf(answers())),
    adminOf(briefOf(answers()), used),
    adminOf(briefOf(answers({ contactNote: undefined })), issued, { tgUserId: 1, tgUsername: null, firstName: null }),
    PROMO_HINT_NO_CODE,
    PROMO_USED,
  ]
  const steps = [...Object.keys(BRIEF_QUESTIONS), ...Object.keys(BRIEF_TEXT_PROMPTS)] as BriefStep[]
  for (const s of steps) texts.push(renderQuestion(s))
  for (const v of Object.values(copy)) if (typeof v === 'string') texts.push(v)
  assert.ok(texts.length > 15)
  for (const t of texts) assert.doesNotMatch(t, FORBIDDEN, `forbidden character in: ${t.slice(0, 80)}`)
})

test('render: escapes user text in the recap and in the owner message', () => {
  const nasty = answers({ task: '<b>срочно</b> & *важно* _очень_ сделать', contactNote: '<i>ООО</i> & Ко' })
  const final = renderFinal({ firstName: '<u>Анна</u>', answers: nasty, promo: issued })
  const admin = adminOf(briefOf(nasty), issued, { ...user, firstName: '<u>Анна</u>' })
  for (const html of [final, admin]) {
    assert.ok(html.includes('&lt;b&gt;срочно&lt;/b&gt; &amp; *важно* _очень_'), html)
    assert.ok(!html.includes('<b>срочно'), html)
    assert.ok(!html.includes('<u>Анна'), html)
  }
  assert.ok(admin.includes('&lt;i&gt;ООО&lt;/i&gt; &amp; Ко'))
  assert.equal(escapeHtml('a<b>&c'), 'a&lt;b&gt;&amp;c')
})

test('render: owner message stays under 4096 even when every character expands on escaping', () => {
  const worst = answers({
    task: '&'.repeat(2000),
    deadline: 'date',
    deadlineNote: '&'.repeat(200),
    contactNote: '&'.repeat(300),
  })
  const msg = adminOf(briefOf(worst), issued, { tgUserId: 555, tgUsername: 'a'.repeat(32), firstName: '&'.repeat(200) })
  assert.ok(msg.length <= 4096, `length ${msg.length}`)
  assert.ok(msg.includes('Полный текст'), 'truncation note is missing')
  const plain = adminOf(briefOf(answers({ task: 'я'.repeat(2000) })))
  assert.ok(plain.length <= 4096, `length ${plain.length}`)
  assert.ok(!plain.includes('&amp;amp;'))
})

test('render: a cut never leaves half an HTML entity', () => {
  const msg = adminOf(briefOf(answers({ task: '<'.repeat(2000) })))
  const task = msg.slice(msg.indexOf('Задача:'))
  assert.doesNotMatch(task, /&(?!lt;|gt;|amp;)/)
  assert.doesNotMatch(task, /&l?t?$/m)
})

test('render: welcome links the policy without asking for consent, the consent step does that', () => {
  const plain = renderWelcome(null, null)
  assert.ok(plain.includes('botfactory.by/privacy'))
  assert.doesNotMatch(plain, /соглаша|согласи/i)
})

test('render: welcome says a question can simply be written', () => {
  assert.match(renderWelcome(null, null), /напишите (его )?сюда/)
})

test('render: welcome greets by name, the page line only for services', () => {
  const plain = renderWelcome(null, null)
  assert.ok(plain.startsWith('Здравствуйте. Это бот BOTFACTORY.'))
  assert.ok(!plain.includes('Вы смотрели страницу'))
  const withPage = renderWelcome('Анна', 'Боты')
  assert.ok(withPage.startsWith('Здравствуйте, Анна. Это бот BOTFACTORY.'))
  assert.ok(withPage.includes('Вы смотрели страницу «Боты».'))
  assert.ok(withPage.includes('Вопросов семь, это займёт около двух минут.'))
  assert.ok(renderWelcome('<i>Х</i>', null).includes('&lt;i&gt;Х&lt;/i&gt;'))
})

test('render: final shows the code and expiry, and no code when already used', () => {
  const ok = renderFinal({ firstName: 'Анна', answers: answers(), promo: issued })
  assert.ok(ok.startsWith('Спасибо, Анна. Мы получили ваши ответы, прочитаем и напишем вам.'))
  assert.ok(ok.includes('Ваш промокод на скидку 5%: <code>BF-5OFF-ABC234</code>'))
  assert.ok(ok.includes('Действует до 07.01.2027. Назовите его, когда будем обсуждать договор.'))
  assert.ok(ok.includes('Нужно: Бот в Telegram, Viber или WhatsApp'))
  assert.ok(ok.includes('Бюджет: Между 3 000 и 7 000 BYN'))
  assert.ok(ok.includes('botfactory.by/prices'))

  const no = renderFinal({ firstName: null, answers: answers(), promo: used })
  assert.ok(no.startsWith('Спасибо. '))
  assert.ok(!no.includes('BF-5OFF'))
  assert.ok(no.includes(PROMO_USED))
})

test('render: the recap cuts the task at 200 characters', () => {
  const out = renderFinal({ firstName: null, answers: answers({ task: 'я'.repeat(500) }), promo: issued })
  assert.ok(out.includes('«' + 'я'.repeat(200) + '…»'))
  assert.ok(!out.includes('я'.repeat(201)))
})

test('render: questions are numbered, the deadline note shares number 3', () => {
  assert.ok(renderQuestion('service').startsWith('Вопрос 1 из 7\n\n<b>Что нужно сделать?</b>'))
  assert.ok(renderQuestion('deadlineNote').startsWith('Вопрос 3 из 7'))
  assert.ok(renderQuestion('task').startsWith('Вопрос 5 из 7'))
  assert.ok(renderQuestion('contact').startsWith('Вопрос 7 из 7'))
})

test('render: owner message carries the label, reasons, source and promo', () => {
  const msg = adminOf(briefOf(answers()))
  assert.ok(msg.startsWith('Новый лид #123. Горячий'))
  assert.ok(msg.includes('Почему: срок до месяца, бюджет назван, решение принимает сам.'))
  assert.ok(msg.includes('@anna'))
  assert.ok(msg.includes('tg://user?id=555'))
  assert.ok(msg.includes('Источник: Боты, блок стоимости'))
  assert.ok(msg.includes('BF-5OFF-ABC234'))
  assert.ok(msg.includes('Компания и связь: ООО Пример, +375 29 000 00 00'))
  const noPromo = adminOf(briefOf(answers()), used)
  assert.ok(noPromo.includes('Промокод: не выдан'))
  assert.ok(!noPromo.includes('BF-5OFF'))
})

test('render: briefRows lists the answers as plain text', () => {
  const rows = briefRows(briefOf(answers({ deadline: 'date', deadlineNote: 'к 1 марта' })))
  assert.deepEqual(rows, [
    { title: 'Нужно', value: 'Бот в Telegram, Viber или WhatsApp' },
    { title: 'Что есть', value: 'Ничего нет, начинаем с нуля' },
    { title: 'Срок', value: 'Есть конкретная дата: к 1 марта' },
    { title: 'Бюджет', value: 'Между 3 000 и 7 000 BYN' },
    { title: 'Решает', value: 'Я сам' },
    { title: 'Компания и связь', value: 'ООО Пример, +375 29 000 00 00' },
  ])
  const noContact = briefRows(briefOf(answers({ contactNote: undefined })))
  assert.ok(!noContact.some((r) => r.title === 'Компания и связь'))
})
