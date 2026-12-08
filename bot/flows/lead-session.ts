// Сессия квиза, к которой относится лид: последняя из начатых не позже создания лида.
// Старый квиз создаёт лид в конце прохождения, поэтому более поздняя сессия (например, нового
// квиза) к старому лиду не относится, и её ответы нельзя подписывать вопросами старого квиза.
export function pickSessionForLead<T extends { startedAt: Date }>(
  sessions: readonly T[],
  leadCreatedAt: Date
): T | undefined {
  return sessions
    .filter((s) => s.startedAt.getTime() <= leadCreatedAt.getTime())
    .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())[0]
}
