// Список команд для отображения в меню Telegram-клиента
export const BOT_COMMANDS = [
  { command: 'start', description: 'Начать сначала' },
  { command: 'promo', description: 'Мой промокод' },
] as const

export const BOT_ADMIN_COMMANDS = [
  ...BOT_COMMANDS,
  { command: 'admin', description: 'Открыть панель управления (admin)' },
  { command: 'check', description: 'Проверить промокод (admin)' },
  { command: 'redeem', description: 'Погасить промокод (admin)' },
] as const
