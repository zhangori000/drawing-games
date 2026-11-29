import {
  communityDoneSchema,
  communityLikeSchema,
  communityPackEnvelopeSchema,
  communityPackListSchema,
  communityPublishedSchema,
  communityReportedListSchema,
  type CommunityLike,
  type CommunityPack,
  type CommunityPackDraft,
  type CommunityPackList,
  type CommunityPublished,
  type CommunityReportReason,
  type CommunityReportedPack,
  type CommunitySort,
  type CommunityTopic,
} from '@drawing-games/protocol'
import { adminHeaders } from '../admin-key'
import { isRecord } from '../browser-storage'
import { DEVICE_HEADER, deviceId } from '../device-id'
import { realtimeHttpUrl } from '../realtime/config'

export class CommunityError extends Error {
  constructor(
    message: string,
    readonly code: string | null,
    readonly status: number | null,
  ) {
    super(message)
    this.name = 'CommunityError'
  }
}

export interface CommunitySearch {
  readonly query: string
  readonly topics: readonly CommunityTopic[]
  readonly sort: CommunitySort
  readonly withDefinitions: boolean
  readonly kidFriendly: boolean
  readonly offset: number
}

const OFFLINE = 'Could not reach community word packs. Check your connection.'
const UNEXPECTED = 'Community word packs sent something unexpected.'

const packEnvelope = communityPackEnvelopeSchema

interface Parser<T> {
  safeParse(
    value: unknown,
  ): { readonly success: true; readonly data: T } | { readonly success: false }
}

export function communitySearchParams(search: CommunitySearch): string {
  const params = new URLSearchParams()
  const query = search.query.trim()
  if (query.length > 0) params.set('q', query)
  if (search.topics.length > 0) params.set('topics', search.topics.join(','))
  if (search.sort !== 'played') params.set('sort', search.sort)
  if (search.withDefinitions) params.set('defs', '1')
  if (search.kidFriendly) params.set('kid', '1')
  if (search.offset > 0) params.set('offset', String(search.offset))
  const text = params.toString()
  return text.length > 0 ? `?${text}` : ''
}

async function request<T>(
  path: string,
  schema: Parser<T>,
  init: {
    readonly method?: string
    readonly body?: unknown
    readonly device?: boolean
    readonly token?: string | null
    readonly admin?: boolean
    readonly signal?: AbortSignal
  } = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (init.body !== undefined) headers['Content-Type'] = 'application/json'
  if (init.device !== false) headers[DEVICE_HEADER] = deviceId()
  if (init.admin) Object.assign(headers, adminHeaders())
  else if (init.token) headers.Authorization = `Bearer ${init.token}`
  let response: Response
  try {
    response = await fetch(realtimeHttpUrl(path), {
      method: init.method ?? 'GET',
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: init.signal,
    })
  } catch (caught) {
    if (caught instanceof DOMException && caught.name === 'AbortError') {
      throw caught
    }
    throw new CommunityError(OFFLINE, null, null)
  }
  let body: unknown = null
  try {
    body = await response.json()
  } catch {
    body = null
  }
  if (!response.ok) {
    const message =
      isRecord(body) && typeof body.error === 'string' ? body.error : UNEXPECTED
    const code =
      isRecord(body) && typeof body.code === 'string' ? body.code : null
    throw new CommunityError(message, code, response.status)
  }
  const parsed = schema.safeParse(body)
  if (!parsed.success)
    throw new CommunityError(UNEXPECTED, null, response.status)
  return parsed.data
}

export function listCommunityPacks(
  search: CommunitySearch,
  signal?: AbortSignal,
): Promise<CommunityPackList> {
  return request(
    `/community/packs${communitySearchParams(search)}`,
    communityPackListSchema,
    { device: false, signal },
  )
}

export async function getCommunityPack(
  packId: string,
  ownerKey: string | null = null,
  signal?: AbortSignal,
): Promise<CommunityPack> {
  const owner =
    ownerKey === null ? '' : `?owner=${encodeURIComponent(ownerKey)}`
  const { pack } = await request(
    `/community/packs/${encodeURIComponent(packId)}${owner}`,
    packEnvelope,
    { signal },
  )
  return pack
}

export function shareCommunityPack(
  draft: CommunityPackDraft,
  token: string | null,
): Promise<CommunityPublished> {
  return request('/community/packs', communityPublishedSchema, {
    method: 'POST',
    body: { draft },
    token,
  })
}

export async function changeCommunityPack(
  packId: string,
  ownerKey: string,
  draft: CommunityPackDraft,
  token: string | null,
): Promise<CommunityPack> {
  const { pack } = await request(
    `/community/packs/${encodeURIComponent(packId)}`,
    packEnvelope,
    { method: 'PUT', body: { ownerKey, draft }, token },
  )
  return pack
}

export async function stopSharingCommunityPack(
  packId: string,
  ownerKey: string,
): Promise<void> {
  await request(
    `/community/packs/${encodeURIComponent(packId)}`,
    communityDoneSchema,
    {
      method: 'DELETE',
      body: { ownerKey },
    },
  )
}

export function likeCommunityPack(packId: string): Promise<CommunityLike> {
  return request(
    `/community/packs/${encodeURIComponent(packId)}/like`,
    communityLikeSchema,
    { method: 'POST' },
  )
}

/** Tells the library a pack was put into a room. Failing is fine: it is only a count. */
export async function countCommunityPlay(packId: string): Promise<void> {
  try {
    await request(
      `/community/packs/${encodeURIComponent(packId)}/play`,
      communityDoneSchema,
      { method: 'POST' },
    )
  } catch {
    // A missed count never blocks a game.
  }
}

export async function reportCommunityPack(
  packId: string,
  reason: CommunityReportReason,
  note: string,
): Promise<void> {
  await request(
    `/community/packs/${encodeURIComponent(packId)}/report`,
    communityDoneSchema,
    { method: 'POST', body: { reason, note } },
  )
}

export async function listReportedPacks(
  signal?: AbortSignal,
): Promise<readonly CommunityReportedPack[]> {
  const { packs } = await request(
    '/community/reports',
    communityReportedListSchema,
    { admin: true, device: false, signal },
  )
  return packs
}

export async function reviewCommunityPack(
  packId: string,
  action: 'hide' | 'restore' | 'remove',
): Promise<void> {
  await request(
    `/community/packs/${encodeURIComponent(packId)}/review`,
    communityDoneSchema,
    { method: 'POST', body: { action }, admin: true, device: false },
  )
}
