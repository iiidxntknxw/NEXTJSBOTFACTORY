import type { EntryUtm } from '../types'
import type { BriefServiceId } from './brief-questions'

// Параметр /start: base64url(JSON {c: код страницы, s: блок, t: время}).
// Тело перенесено из bot/composers/start.ts без изменения поведения.
export function decodeStartPayload(raw: string | undefined, nowMs: number = Date.now()): EntryUtm {
  const fallback: EntryUtm = { cluster: 'organic', section: 'direct', ts: nowMs / 1000 }
  if (!raw) return fallback
  try {
    // base64url → base64
    const b64 = raw.replace(/-/g, '+').replace(/_/g, '/')
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
    const json =
      typeof globalThis.Buffer !== 'undefined'
        ? globalThis.Buffer.from(padded, 'base64').toString('utf8')
        : globalThis.atob(padded)
    const parsed = JSON.parse(json) as { c?: string; s?: string; t?: number }
    return {
      cluster: typeof parsed.c === 'string' ? parsed.c.slice(0, 24) : 'organic',
      section: typeof parsed.s === 'string' ? parsed.s.slice(0, 32) : 'direct',
      ts: typeof parsed.t === 'number' ? parsed.t : nowMs / 1000,
    }
  } catch {
    return fallback
  }
}

// Коды страниц: wb сайты, bt боты, ma старые Mini Apps (теперь боты), ap приложения,
// cr CRM, ai интеграции, pr страница цен, ct контакты.
const SERVICE_BY_CODE: Record<string, BriefServiceId> = {
  wb: 'web',
  bt: 'bot',
  ma: 'bot',
  ap: 'app',
  cr: 'crm',
  ai: 'ai',
}

const PAGE_NAME_BY_CODE: Record<string, string> = {
  wb: 'Сайты',
  bt: 'Боты',
  ma: 'Боты',
  ap: 'Мобильные приложения',
  cr: 'CRM',
  ai: 'Интеграции',
}

const SECTION_LABEL: Record<string, string> = {
  pricing: 'блок стоимости',
  prices: 'страница цен',
  contact: 'страница контактов',
}

export function briefServiceFromEntry(entry: EntryUtm | undefined): BriefServiceId | null {
  return (entry && SERVICE_BY_CODE[entry.cluster]) || null
}

export function entryPageName(entry: EntryUtm | undefined): string | null {
  return (entry && PAGE_NAME_BY_CODE[entry.cluster]) || null
}

// Источник для уведомления владельцу. Для старых и неизвестных кодов остаётся «код / блок».
export function entrySourceLabel(entry: EntryUtm | undefined): string {
  if (!entry || entry.cluster === 'organic') return 'без метки'
  const page = entryPageName(entry)
  const section = SECTION_LABEL[entry.section]
  if (page && section) return `${page}, ${section}`
  if (page) return page
  if (section) return section
  return `${entry.cluster} / ${entry.section}`
}
