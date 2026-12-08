import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { LEAD_CLUSTER_LABEL, LEAD_CLUSTER_SHORT } from '../../bot/flows/lead-labels'

const CLUSTERS = ['web', 'bot', 'miniapp', 'ai', 'app', 'crm'] as const

test('lead labels: every lead cluster has a full and a short label', () => {
  for (const c of CLUSTERS) {
    assert.ok(LEAD_CLUSTER_LABEL[c], `no label for ${c}`)
    assert.ok(LEAD_CLUSTER_SHORT[c], `no short label for ${c}`)
  }
  assert.deepEqual(Object.keys(LEAD_CLUSTER_LABEL).sort(), [...CLUSTERS].sort())
  assert.equal(LEAD_CLUSTER_LABEL.ai, 'Интеграции и ИИ')
  assert.equal(LEAD_CLUSTER_LABEL.app, 'Мобильное приложение')
  assert.equal(LEAD_CLUSTER_LABEL.crm, 'CRM')
})

test('migration 0002 adds only leads.brief', () => {
  const dir = join(process.cwd(), 'bot/db/migrations')
  const files = readdirSync(dir).filter((f) => /^0002_.*\.sql$/.test(f))
  assert.equal(files.length, 1, 'expected exactly one 0002 migration')
  const sql = readFileSync(join(dir, files[0]), 'utf8')
  const statements = sql
    .split('--> statement-breakpoint')
    .map((s) => s.trim())
    .filter(Boolean)
  assert.equal(statements.length, 1)
  assert.match(statements[0], /^ALTER TABLE "leads" ADD COLUMN "brief" jsonb;?$/)
})
