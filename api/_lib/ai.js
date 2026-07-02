// ---------------------------------------------------------------------------
// AI follow-up drafting. Turns an invoice + optional context into a tailored
// reminder via Claude. This is the "AI" in the product that was previously just
// a claim — one Haiku call per click, cheap and fast, with the output kept
// strictly parseable so the UI can drop it straight into editable fields.
// ---------------------------------------------------------------------------

import Anthropic from '@anthropic-ai/sdk'
import { config } from './config.js'

const SYSTEM = `You are an accounts-receivable assistant for a small business, drafting a single payment-reminder message to a client about an overdue or upcoming invoice.

Rules:
- Tone: professional, courteous, and clear. Escalate firmness with how overdue it is (gentle when due soon, firm and direct at 7+ days, serious at 14+), but never threatening or rude.
- Only use facts provided. Do not invent payment history, amounts, dates, or names.
- Australian business English. No emojis.
- If the channel is "sms", the message MUST be at most 155 characters, one short paragraph, no subject.
- If the channel is "email", include a concise subject (max 90 characters) and a short body of 2-4 short paragraphs, signed off with the business name provided.
- Do not include a payment link or legal footer; those are added separately.

Respond with ONLY a JSON object and nothing else (no markdown, no code fences):
For email: {"subject": "...", "body": "..."}
For sms:   {"body": "..."}`

function buildUserPrompt(invoice, channel, extraContext) {
  const lines = [
    `Channel: ${channel}`,
    `Business name (sign-off): ${config.fromName}`,
    `Client name: ${invoice.client_name || 'the client'}`,
    `Invoice number: ${invoice.invoice_number}`,
    `Amount due: $${invoice.amount_due}`,
    `Due date: ${invoice.due_date_friendly || invoice.due_date}`,
    `Days overdue: ${invoice.days_overdue} (negative means not yet due)`,
  ]
  if (extraContext) lines.push(`Additional context from the sender: ${extraContext}`)
  return lines.join('\n')
}

function extractJson(text) {
  const trimmed = String(text || '').trim()
  // Tolerate accidental code fences or surrounding prose.
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = fenced ? fenced[1] : trimmed
  const start = candidate.indexOf('{')
  const end = candidate.lastIndexOf('}')
  if (start === -1 || end === -1) throw new Error('No JSON object in model output')
  return JSON.parse(candidate.slice(start, end + 1))
}

// Returns { subject?, body }. Throws on config/API/parse failure.
export async function generateFollowup(invoice, channel, extraContext) {
  if (!config.anthropicApiKey) {
    throw new Error('ANTHROPIC_API_KEY is not set')
  }
  const client = new Anthropic({ apiKey: config.anthropicApiKey })
  const msg = await client.messages.create({
    model: config.aiModel,
    max_tokens: 600,
    system: SYSTEM,
    messages: [{ role: 'user', content: buildUserPrompt(invoice, channel, extraContext) }],
  })
  const text = (msg.content || [])
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('')
  const draft = extractJson(text)

  if (channel === 'sms') {
    return { body: String(draft.body || '').slice(0, 160) }
  }
  return {
    subject: String(draft.subject || '').slice(0, 100),
    body: String(draft.body || ''),
  }
}
