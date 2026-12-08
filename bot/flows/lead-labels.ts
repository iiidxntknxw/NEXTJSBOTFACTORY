import type { LeadCluster } from '../db/schema'

// Подписи услуг для лидов (старые и новые значения колонки leads.cluster).
export const LEAD_CLUSTER_LABEL: Record<LeadCluster, string> = {
  web: 'Сайт под ключ',
  bot: 'Telegram-бот',
  miniapp: 'Telegram Mini App',
  ai: 'Интеграции и ИИ',
  app: 'Мобильное приложение',
  crm: 'CRM',
}

export const LEAD_CLUSTER_SHORT: Record<LeadCluster, string> = {
  web: 'Сайт',
  bot: 'Бот',
  miniapp: 'Mini App',
  ai: 'Интеграции и ИИ',
  app: 'Приложение',
  crm: 'CRM',
}
