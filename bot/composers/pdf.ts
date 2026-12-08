import 'server-only'
import type { Api } from 'grammy'
import { Composer } from 'grammy'
import { PDF_CAPTION } from '../copy/ru'
import { sendChecklistPdf } from '../services/pdf-delivery'
import type { MyContext } from '../types'

const CB_REVEAL_PDF = 'reveal:pdf'

type PdfDeps = { sendPdf: (api: Api, chatId: number, caption: string) => Promise<boolean> }

// Кнопка «PDF-чеклист» в финале квиза.
export function createPdfComposer(deps: PdfDeps): Composer<MyContext> {
  const composer = new Composer<MyContext>()
  composer.callbackQuery(CB_REVEAL_PDF, async (ctx) => {
    await ctx.answerCallbackQuery()
    if (!ctx.chat) return
    const ok = await deps.sendPdf(ctx.api, ctx.chat.id, PDF_CAPTION)
    if (!ok) {
      await ctx.reply('PDF временно недоступен — напишите founder, пришлём вручную.')
    }
  })
  return composer
}

export const pdfComposer = createPdfComposer({ sendPdf: sendChecklistPdf })
