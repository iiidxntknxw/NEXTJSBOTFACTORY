import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'

type Redirect = {
  source: string
  destination: string
  permanent?: boolean
  has?: Array<{ type: string; value?: string }>
}
const require = createRequire(import.meta.url)
type HeaderRule = {
  source: string
  has?: Array<{ type: string; value?: string }>
  headers: Array<{ key: string; value: string }>
}
const config = require('../../next.config.js') as {
  redirects?: () => Promise<Redirect[]>
  headers?: () => Promise<HeaderRule[]>
}

async function rules(): Promise<Redirect[]> {
  assert.ok(config.redirects, 'next.config.js has no redirects')
  return config.redirects()
}

test('redirects: the old marketing pages on the bot host go to the main site', async () => {
  const bySource = new Map((await rules()).map((r) => [r.source, r.destination]))
  assert.equal(bySource.get('/'), 'https://botfactory.by/')
  assert.equal(bySource.get('/services'), 'https://botfactory.by/services')
  assert.equal(bySource.get('/services/:slug'), 'https://botfactory.by/services/:slug')
  assert.equal(bySource.get('/contact'), 'https://botfactory.by/contact')
  assert.equal(bySource.get('/privacy'), 'https://botfactory.by/privacy')
  assert.equal(bySource.get('/llms.txt'), 'https://botfactory.by/llms.txt')
  assert.equal(bySource.get('/llms-full.txt'), 'https://botfactory.by/llms.txt')
})

test('redirects: every rule is permanent and works only for the bot host', async () => {
  for (const rule of await rules()) {
    assert.equal(rule.permanent, true, rule.source)
    assert.deepEqual(rule.has, [{ type: 'host', value: 'bot.botfactory.by' }], rule.source)
    assert.ok(rule.destination.startsWith('https://botfactory.by/'), rule.source)
  }
})

test('redirects: the Mini App, the API, the webhook and the cron job are never redirected', async () => {
  for (const rule of await rules()) {
    assert.doesNotMatch(rule.source, /^\/(admin|api)/, rule.source)
    assert.doesNotMatch(rule.source, /\*|:path/, `${rule.source} would catch more than the old pages`)
  }
})

test('headers: bot.botfactory.by sends X-Robots-Tag noindex, nofollow on every route', async () => {
  assert.ok(config.headers, 'next.config.js has no headers')
  const all = await config.headers()
  const botRule = all.find(
    (rule) =>
      rule.source === '/:path*' &&
      rule.has?.some((cond) => cond.type === 'host' && cond.value === 'bot.botfactory.by'),
  )
  assert.ok(botRule, 'missing bot.botfactory.by X-Robots-Tag header rule')
  assert.deepEqual(botRule.headers, [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }])
})
