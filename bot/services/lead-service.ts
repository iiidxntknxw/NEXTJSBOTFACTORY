import 'server-only'
import { and, eq, isNull, sql } from 'drizzle-orm'
import { db } from '../db/client'
import {
  leads,
  quizSessions,
  users,
  type LeadRow,
  type LeadStatus,
  type NewLeadRow,
  type QuizAnswerEntry,
  type UserRow,
} from '../db/schema'

// =====================================================================
// Users (upsert on Telegram user identity)
// =====================================================================

export async function upsertUser(input: {
  tgUserId: number
  tgUsername?: string | null
  firstName?: string | null
  langCode?: string | null
}): Promise<UserRow> {
  const [row] = await db
    .insert(users)
    .values({
      tgUserId: input.tgUserId,
      tgUsername: input.tgUsername ?? null,
      firstName: input.firstName ?? null,
      langCode: input.langCode ?? null,
    })
    .onConflictDoUpdate({
      target: users.tgUserId,
      set: {
        tgUsername: input.tgUsername ?? null,
        firstName: input.firstName ?? null,
        langCode: input.langCode ?? null,
        lastSeenAt: new Date(),
      },
    })
    .returning()
  return row
}

// Время согласия на обработку данных квиза. Уже данное согласие не перезаписывается.
export async function recordConsent(userId: number): Promise<void> {
  await db
    .update(users)
    .set({ privacyConsentAt: new Date() })
    .where(and(eq(users.id, userId), isNull(users.privacyConsentAt)))
}

export async function findUserById(id: number): Promise<UserRow | null> {
  const [row] = await db.select().from(users).where(eq(users.id, id)).limit(1)
  return row ?? null
}

export async function findUserByTgId(tgUserId: number): Promise<UserRow | null> {
  const [row] = await db.select().from(users).where(eq(users.tgUserId, tgUserId)).limit(1)
  return row ?? null
}

// =====================================================================
// Quiz sessions
// =====================================================================

export async function startQuizSession(userId: number): Promise<number> {
  const [row] = await db
    .insert(quizSessions)
    .values({ userId, answers: [], completed: false })
    .returning({ id: quizSessions.id })
  return row.id
}

export async function saveQuizAnswers(
  sessionId: number,
  answers: QuizAnswerEntry[]
): Promise<void> {
  await db.update(quizSessions).set({ answers }).where(eq(quizSessions.id, sessionId))
}

// Занимает сессию квиза: true только для первого из параллельных запросов, поэтому
// заявка не создаётся дважды при повторной отправке последнего ответа.
export async function claimQuizSession(sessionId: number): Promise<boolean> {
  const rows = await db
    .update(quizSessions)
    .set({ completed: true, completedAt: new Date() })
    .where(and(eq(quizSessions.id, sessionId), eq(quizSessions.completed, false)))
    .returning({ id: quizSessions.id })
  return rows.length > 0
}

// Снимает занятие, если заявку сохранить не удалось: повторная отправка тогда сработает.
export async function releaseQuizSession(sessionId: number): Promise<void> {
  await db
    .update(quizSessions)
    .set({ completed: false, completedAt: null })
    .where(eq(quizSessions.id, sessionId))
}

// =====================================================================
// Leads
// =====================================================================

export async function createLead(input: NewLeadRow): Promise<LeadRow> {
  const [row] = await db.insert(leads).values(input).returning()
  return row
}

export async function updateLeadStatus(
  leadId: number,
  status: LeadStatus
): Promise<LeadRow | null> {
  const [row] = await db
    .update(leads)
    .set({ status, updatedAt: new Date() })
    .where(eq(leads.id, leadId))
    .returning()
  return row ?? null
}

export async function findLeadById(leadId: number): Promise<LeadRow | null> {
  const [row] = await db.select().from(leads).where(eq(leads.id, leadId)).limit(1)
  return row ?? null
}

export async function findLatestLeadForUser(userId: number): Promise<LeadRow | null> {
  const rows = await db
    .select()
    .from(leads)
    .where(eq(leads.userId, userId))
    .orderBy(sql`${leads.createdAt} DESC`)
    .limit(1)
  return rows[0] ?? null
}
