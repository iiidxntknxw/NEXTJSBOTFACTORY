export const BRIEF_PROMO_PCT = 5
export const BRIEF_PROMO_DAYS = 30

export type PromoRecord = { id: number; code: string; redeemedAt: Date | null; expiresAt: Date }

export type PromoDecision =
  | { action: 'issue' }
  | { action: 'reuse'; id: number; code: string; expiresAt: Date }
  | { action: 'used' }

export type BriefPromo =
  | { kind: 'issued' | 'reused'; id: number; code: string; expiresAt: Date }
  | { kind: 'used' }

// Действующий код (не погашен, срок не вышел) показывается тот же; иначе, если человек уже
// использовал код, нового нет; иначе выпускается новый. Просроченный неиспользованный код
// не мешает: человек вернулся и снова рассказал о задаче.
export function decideBriefPromo(records: readonly PromoRecord[], now: Date): PromoDecision {
  const t = now.getTime()
  const active = records
    .filter((r) => !r.redeemedAt && r.expiresAt.getTime() > t)
    .sort((a, b) => b.expiresAt.getTime() - a.expiresAt.getTime())
  if (active.length > 0) {
    const r = active[0]
    return { action: 'reuse', id: r.id, code: r.code, expiresAt: r.expiresAt }
  }
  if (records.some((r) => r.redeemedAt)) return { action: 'used' }
  return { action: 'issue' }
}
