import type { CopilotContext } from '../domain/commandCentre'

export async function getCopilotAvailability(): Promise<boolean> {
  const response = await fetch('/api/copilot', { method: 'GET', headers: { accept: 'application/json' } })
  if (!response.ok) throw new Error('The Copilot service could not be reached.')
  const result: unknown = await response.json()
  if (!result || typeof result !== 'object' || !('available' in result) || typeof result.available !== 'boolean') {
    throw new Error('The Copilot service returned an invalid status.')
  }
  return result.available
}

export async function requestCopilotExplanation(context: CopilotContext): Promise<string> {
  const response = await fetch('/api/copilot', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(context),
  })
  const result: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = result && typeof result === 'object' && 'error' in result && typeof result.error === 'string'
      ? result.error
      : `Copilot request failed with HTTP ${response.status}.`
    throw new Error(message)
  }
  if (!result || typeof result !== 'object' || !('explanation' in result) || typeof result.explanation !== 'string') {
    throw new Error('The Copilot service returned an invalid explanation.')
  }
  return result.explanation
}
