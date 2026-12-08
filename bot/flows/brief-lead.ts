import type { LeadBrief, LeadCluster, NewLeadRow } from '../db/schema'
import type { EntryUtm } from '../types'
import { scoreBrief } from './brief-label'
import { toAnswers, type BriefState } from './brief-flow'
import type { BriefPromo } from './promo-rule'

const SERVICE_CLUSTERS: readonly string[] = ['web', 'bot', 'app', 'crm', 'ai']

export type BriefLeadInput = {
  userId: number
  state: BriefState
  entry: EntryUtm | undefined
  promo: BriefPromo
}

// Запись лида по завершённой анкете. Чистая функция: базу и Telegram трогает brief-service.
export function buildBriefLead(i: BriefLeadInput): NewLeadRow {
  const a = toAnswers(i.state)
  const score = scoreBrief(a)
  const brief: LeadBrief = {
    version: 2,
    service: a.service,
    task: a.task,
    existing: a.existing,
    deadline: a.deadline,
    ...(a.deadlineNote !== undefined && { deadlineNote: a.deadlineNote }),
    budget: a.budget,
    decider: a.decider,
    ...(a.contactNote !== undefined && { contactNote: a.contactNote }),
    points: score.points,
    label: score.label,
    reasons: score.reasons,
  }
  return {
    userId: i.userId,
    cluster: SERVICE_CLUSTERS.includes(a.service) ? (a.service as LeadCluster) : null,
    scoreVector: null,
    utmCluster: i.entry?.cluster ?? 'organic',
    utmSection: i.entry?.section ?? 'direct',
    promocodeId: i.promo.kind === 'used' ? null : i.promo.id,
    reportText: null,
    reportSource: null,
    status: 'new',
    brief,
  }
}
