import { adminHeaders } from '../admin-key'
import { isRecord } from '../browser-storage'
import { realtimeHttpUrl } from '../realtime/config'
import {
  parseLoadReport,
  parseTestAlertResult,
  type LoadReport,
  type TestAlertResult,
} from './report'

export class LoadApiError extends Error {
  constructor(
    message: string,
    /** 404 means the developer key is missing or wrong. */
    readonly status: number | null,
  ) {
    super(message)
    this.name = 'LoadApiError'
  }
}

const OFFLINE = 'Could not reach the game server. Check your connection.'
const UNEXPECTED = 'The game server sent something unexpected.'
const TOO_MANY = 'Too many checks. Try again in a moment.'

async function request<T>(
  path: string,
  parse: (value: unknown) => T | null,
  init: { readonly method?: string; readonly signal?: AbortSignal } = {},
): Promise<T> {
  let response: Response
  try {
    // No body, so no Content-Type: only requests that carry JSON must say so.
    response = await fetch(realtimeHttpUrl(path), {
      method: init.method ?? 'GET',
      headers: { Accept: 'application/json', ...adminHeaders() },
      signal: init.signal,
    })
  } catch (caught) {
    if (caught instanceof DOMException && caught.name === 'AbortError') {
      throw caught
    }
    throw new LoadApiError(OFFLINE, null)
  }
  let body: unknown = null
  try {
    body = await response.json()
  } catch {
    body = null
  }
  if (!response.ok) {
    const message =
      response.status === 429
        ? TOO_MANY
        : isRecord(body) && typeof body.error === 'string'
          ? body.error
          : UNEXPECTED
    throw new LoadApiError(message, response.status)
  }
  const parsed = parse(body)
  if (parsed === null) throw new LoadApiError(UNEXPECTED, response.status)
  return parsed
}

/** The developer's load report. A 404 means the key is missing or wrong. */
export function getLoadReport(signal?: AbortSignal): Promise<LoadReport> {
  return request('/admin/load', parseLoadReport, { signal })
}

export function sendTestAlert(): Promise<TestAlertResult> {
  return request('/admin/load/test-alert', parseTestAlertResult, {
    method: 'POST',
  })
}
