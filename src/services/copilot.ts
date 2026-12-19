import type { AskCopilotContext, CopilotContext } from '../domain/commandCentre'
import type { CopilotDraftType } from '../types/data'

export type CopilotRequestContext = CopilotContext | AskCopilotContext

export interface CopilotHealth {
  available: boolean
  provider?: string
  routeDeployed?: boolean
  keyConfigured?: boolean
  modelConfigured?: boolean
  model?: string | null
  originAllowListConfigured?: boolean
  originAllowListSize?: number
  sameOriginAllowed?: boolean
  providerReachable?: boolean | null
  modelAvailable?: boolean | null
}

export interface CopilotChatMessage { role: 'user' | 'assistant'; content: string }
export interface CopilotChatRequest {
  mode: 'chat'
  messages: CopilotChatMessage[]
  context: string
  facts: Array<{ label: string; value: string }>
  sources: Array<{ label: string; path: string }>
}

export async function getCopilotAvailability(): Promise<boolean> {
  const health = await getCopilotHealth()
  return health.available
}

export async function getCopilotHealth(): Promise<CopilotHealth> {
  const response = await fetch('/api/copilot', { method: 'GET', headers: { accept: 'application/json' } })
  if (!response.ok) throw new Error('The Copilot service could not be reached.')
  const result: unknown = await response.json()
  if (!result || typeof result !== 'object' || !('available' in result) || typeof result.available !== 'boolean') {
    throw new Error('The Copilot service returned an invalid status.')
  }
  return result as CopilotHealth
}

async function postCopilot<T extends string>(body: unknown, field: T): Promise<string> {
  const response = await fetch('/api/copilot', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(body),
  })
  const result: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = result && typeof result === 'object' && 'error' in result && typeof result.error === 'string'
      ? result.error
      : `Copilot request failed with HTTP ${response.status}.`
    throw new Error(message)
  }
  if (!result || typeof result !== 'object' || !(field in result) || typeof (result as Record<string, unknown>)[field] !== 'string') {
    throw new Error('The Copilot service returned an invalid explanation.')
  }
  return (result as Record<string, string>)[field]
}

export async function requestCopilotExplanation(context: CopilotRequestContext): Promise<string> {
  return postCopilot(context, 'explanation')
}

export async function askCopilot(context: AskCopilotContext): Promise<string> {
  return postCopilot(context, 'explanation')
}

export async function chatWithCopilot(context: CopilotChatRequest): Promise<string> {
  return postCopilot(context, 'reply')
}

export async function requestCopilotDraft(input: { mode: 'draft'; draftType: CopilotDraftType; request: string; facts: Array<{ label: string; value: string }> }): Promise<string> {
  return postCopilot(input, 'draft')
}
