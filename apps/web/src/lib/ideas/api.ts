import {
  IDEA_ERROR_CODES,
  ideaCommentListSchema,
  ideaCommentSchema,
  ideaLikeSchema,
  ideaListSchema,
  ideaLookupSchema,
  ideaMergeResultSchema,
  ideaSchema,
  ideaSimilarListSchema,
  ideaSuggestionListSchema,
  type Idea,
  type IdeaComment,
  type IdeaCommentDraft,
  type IdeaCommentList,
  type IdeaDraft,
  type IdeaErrorCode,
  type IdeaLike,
  type IdeaList,
  type IdeaLookup,
  type IdeaMergeResult,
  type IdeaSort,
  type IdeaStatus,
  type IdeaSuggestionList,
  type IdeaTopic,
} from '@drawing-games/protocol'

import { adminHeaders } from '../admin-key'
import { isRecord } from '../browser-storage'
import { DEVICE_HEADER, deviceId } from '../device-id'
import { realtimeHttpUrl } from '../realtime/config'

export type IdeasApiErrorCode = IdeaErrorCode | 'NETWORK'

export class IdeasApiError extends Error {
  constructor(
    readonly code: IdeasApiErrorCode,
    message: string,
    readonly status: number | null,
  ) {
    super(message)
    this.name = 'IdeasApiError'
  }
}

export function ideasErrorMessage(error: unknown): string {
  return error instanceof IdeasApiError
    ? error.message
    : 'Something went wrong. Try again.'
}

interface Parser<T> {
  parse(value: unknown): T
}

interface RequestOptions {
  readonly method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  readonly body?: unknown
  /** The signed-in account's token, sent only to show its username. */
  readonly accountToken?: string | null
  /** Send the developer's key instead of an account token. */
  readonly asDeveloper?: boolean
}

const UNEXPECTED = 'The idea board sent an unexpected answer. Try again.'

async function send(path: string, options: RequestOptions): Promise<unknown> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    [DEVICE_HEADER]: deviceId(),
  }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (options.asDeveloper) Object.assign(headers, adminHeaders())
  else if (options.accountToken) {
    headers.Authorization = `Bearer ${options.accountToken}`
  }

  let response: Response
  try {
    response = await fetch(realtimeHttpUrl(path), {
      method: options.method ?? 'GET',
      headers,
      cache: 'no-store',
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
    })
  } catch {
    throw new IdeasApiError(
      'NETWORK',
      'Can’t reach the idea board. Check your connection and try again.',
      null,
    )
  }
  const body: unknown = await response.json().catch(() => null)
  if (response.ok) return body
  const code = isRecord(body) ? body.code : undefined
  const message = isRecord(body) ? body.error : undefined
  throw new IdeasApiError(
    IDEA_ERROR_CODES.find((known) => known === code) ??
      (response.status === 404 ? 'NOT_FOUND' : 'UNAVAILABLE'),
    typeof message === 'string' && message.length > 0
      ? message
      : 'The idea board had a problem. Try again in a moment.',
    response.status,
  )
}

async function request<T>(
  schema: Parser<T>,
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const body = await send(path, options)
  try {
    return schema.parse(body)
  } catch {
    throw new IdeasApiError('UNAVAILABLE', UNEXPECTED, null)
  }
}

export interface IdeaListQuery {
  readonly sort: IdeaSort
  readonly statuses?: readonly IdeaStatus[]
  readonly topics?: readonly IdeaTopic[]
  readonly offset?: number
  /** The developer's view: hidden ideas too. */
  readonly everything?: boolean
}

export function ideaListPath(query: IdeaListQuery): string {
  const params = new URLSearchParams({ sort: query.sort })
  if (query.statuses?.length) params.set('status', query.statuses.join(','))
  if (query.topics?.length) params.set('topic', query.topics.join(','))
  if (query.offset) params.set('offset', String(query.offset))
  if (query.everything) params.set('view', 'all')
  return `/ideas?${params.toString()}`
}

export function listIdeas(query: IdeaListQuery): Promise<IdeaList> {
  return request(ideaListSchema, ideaListPath(query), {
    asDeveloper: query.everything,
  })
}

export function getIdea(id: string, everything = false): Promise<IdeaLookup> {
  return request(
    ideaLookupSchema,
    `/ideas/${id}${everything ? '?view=all' : ''}`,
    {
      asDeveloper: everything,
    },
  )
}

export function getComments(
  id: string,
  offset: number,
  everything = false,
): Promise<IdeaCommentList> {
  const params = new URLSearchParams({ offset: String(offset) })
  if (everything) params.set('view', 'all')
  return request(ideaCommentListSchema, `/ideas/${id}/comments?${params}`, {
    asDeveloper: everything,
  })
}

export async function similarIdeas(
  title: string,
  details: string,
): Promise<Idea[]> {
  const found = await request(ideaSimilarListSchema, '/ideas/similar', {
    method: 'POST',
    body: { title, details },
  })
  return found.ideas
}

export function postIdea(
  draft: IdeaDraft,
  accountToken: string | null,
): Promise<Idea> {
  return request(ideaSchema, '/ideas', {
    method: 'POST',
    body: draft,
    accountToken: draft.showName ? accountToken : null,
  })
}

export async function deleteIdea(id: string): Promise<void> {
  await send(`/ideas/${id}`, { method: 'DELETE' })
}

export function setLike(id: string, liked: boolean): Promise<IdeaLike> {
  return request(ideaLikeSchema, `/ideas/${id}/like`, {
    method: 'PUT',
    body: { liked },
  })
}

export function postComment(
  ideaId: string,
  draft: IdeaCommentDraft,
  accountToken: string | null,
): Promise<IdeaComment> {
  return request(ideaCommentSchema, `/ideas/${ideaId}/comments`, {
    method: 'POST',
    body: draft,
    accountToken: draft.showName ? accountToken : null,
    asDeveloper: draft.asDeveloper === true,
  })
}

export async function deleteComment(
  ideaId: string,
  commentId: string,
): Promise<void> {
  await send(`/ideas/${ideaId}/comments/${commentId}`, { method: 'DELETE' })
}

/** Everything below is the developer's: other people get "not found". */

export function getSuggestions(offset: number): Promise<IdeaSuggestionList> {
  return request(
    ideaSuggestionListSchema,
    `/ideas/admin/suggestions?offset=${offset}`,
    { asDeveloper: true },
  )
}

export function mergeIdeas(a: string, b: string): Promise<IdeaMergeResult> {
  return request(ideaMergeResultSchema, '/ideas/admin/merge', {
    method: 'POST',
    body: { a, b },
    asDeveloper: true,
  })
}

export async function unmergeIdea(id: string): Promise<void> {
  await send('/ideas/admin/unmerge', {
    method: 'POST',
    body: { id },
    asDeveloper: true,
  })
}

export async function setApart(
  a: string,
  b: string,
  apart: boolean,
): Promise<void> {
  await send('/ideas/admin/apart', {
    method: 'PUT',
    body: { a, b, apart },
    asDeveloper: true,
  })
}

export async function setIdeaStatus(
  id: string,
  status: IdeaStatus,
  note: string,
): Promise<void> {
  await send(`/ideas/${id}/status`, {
    method: 'PUT',
    body: { status, note },
    asDeveloper: true,
  })
}

export async function setIdeaHidden(
  id: string,
  hidden: boolean,
): Promise<void> {
  await send(`/ideas/${id}/hidden`, {
    method: 'PUT',
    body: { hidden },
    asDeveloper: true,
  })
}

export async function setCommentHidden(
  ideaId: string,
  commentId: string,
  hidden: boolean,
): Promise<void> {
  await send(`/ideas/${ideaId}/comments/${commentId}/hidden`, {
    method: 'PUT',
    body: { hidden },
    asDeveloper: true,
  })
}
