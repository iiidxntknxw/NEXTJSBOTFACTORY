import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BRIEF_LABEL_BADGE, CLUSTER_LABEL_SHORT } from '../../lib/admin/labels'

test('admin labels: the service filter knows the new services and keeps the old ones', () => {
  assert.equal(CLUSTER_LABEL_SHORT.app, 'Приложение')
  assert.equal(CLUSTER_LABEL_SHORT.crm, 'CRM')
  assert.equal(CLUSTER_LABEL_SHORT.ai, 'Интеграции и ИИ')
  assert.equal(CLUSTER_LABEL_SHORT.web, 'Сайт')
  assert.equal(CLUSTER_LABEL_SHORT.bot, 'Бот')
  assert.equal(CLUSTER_LABEL_SHORT.miniapp, 'Mini App')
})

test('admin labels: every brief label has its own badge style', () => {
  const classes = (['hot', 'warm', 'cold'] as const).map((l) => BRIEF_LABEL_BADGE[l])
  for (const c of classes) assert.ok(c && c.length > 0)
  assert.equal(new Set(classes).size, 3)
})
