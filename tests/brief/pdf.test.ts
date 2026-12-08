import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { BriefDeps } from '../../bot/composers/brief'
import { createPdfComposer } from '../../bot/composers/pdf'
import { callbackUpdate, makeHarness } from './helpers'

const UID = 4242
const unused = async () => {
  throw new Error('not used by the PDF button')
}
const deps: BriefDeps = { now: Date.now, upsertUser: unused, recordConsent: unused, startSession: unused, finish: unused }

test('pdf: the PDF button of the quiz result sends the checklist to the same chat', async () => {
  const sent: number[] = []
  const h = makeHarness(deps, {
    extra: [createPdfComposer({ sendPdf: async (_api, chatId) => { sent.push(chatId); return true } })],
  })
  await h.send(callbackUpdate(UID, 'reveal:pdf'))
  assert.deepEqual(sent, [UID])
  assert.deepEqual(h.fellThrough, [])
  assert.equal(h.messages().length, 0)
})

test('pdf: when the file cannot be sent the person is told, not left waiting', async () => {
  const h = makeHarness(deps, {
    extra: [createPdfComposer({ sendPdf: async () => false })],
  })
  await h.send(callbackUpdate(UID, 'reveal:pdf'))
  assert.equal(h.messages().length, 1)
  assert.match(h.lastMessage()!.text, /PDF/)
})
