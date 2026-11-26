import type { MatchCreditView } from '@drawing-games/game-core'
import { expect, test } from 'vitest'

import { ManualTimers } from '../testing/manual-timers'
import { FakeSocket, ack, domainEvent, makeView } from '../testing/fake-socket'
import { installMemoryStorage } from '../testing/memory-storage'
import { getWordHistory } from '../word-history'
import type { SeatStore } from './connection-types'
import { GUESS_SPACING_MS } from './guess-pacer'
import {
  RoomClient,
  accountLinkNotice,
  drawableCanvasId,
  feedbackForCanvas,
  type AccountTokenSource,
} from './room-client'
import { DEFAULT_COMMAND_TIMEOUT_MS } from './room-connection'

test('drawing batches only target the canvas the view says this member may draw on', () => {
  expect(drawableCanvasId(null)).toBeNull()
  expect(drawableCanvasId(makeView({ phase: 'lobby' }))).toBeNull()

  const round = (canDraw: boolean) => ({
    number: 1,
    mine: { canvasId: 'm1-r1-A', canDraw },
  })
  expect(
    drawableCanvasId(makeView({ phase: 'drawing', round: round(true) })),
  ).toBe('m1-r1-A')
  expect(
    drawableCanvasId(makeView({ phase: 'drawing', round: round(false) })),
  ).toBeNull()
  expect(
    drawableCanvasId(makeView({ phase: 'word-draft', round: round(true) })),
  ).toBeNull()

  const showdown = (canDraw: boolean) => ({
    mine: { canvasId: 'm1-sd-B-2', canDraw },
  })
  expect(
    drawableCanvasId(makeView({ phase: 'showdown', showdown: showdown(true) })),
  ).toBe('m1-sd-B-2')
  expect(
    drawableCanvasId(
      makeView({ phase: 'showdown', showdown: showdown(false) }),
    ),
  ).toBeNull()
  expect(
    drawableCanvasId(makeView({ phase: 'round-results', round: round(true) })),
  ).toBeNull()
})

const ROOM = 'ABCDE'
const RESUME_TOKEN = 'resume-token-abcdefghijklmnop'
const MINA = 'mina_42.abcdefghijklmnopqrstuvwxyzABCDEF012345'
const MINA_AGAIN = 'mina_42.ZYXWVUTSRQPONMLKJIHGFEDCBA9876543210'
const OTTO = 'otto.abcdefghijklmnopqrstuvwxyzABCDEF012345'

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0))

class FakeAccountTokens implements AccountTokenSource {
  private readonly listeners = new Set<() => void>()
  constructor(public token: string | null) {}
  read = () => this.token
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }
  set(token: string | null) {
    this.token = token
    for (const listener of [...this.listeners]) listener()
  }
  get listenerCount() {
    return this.listeners.size
  }
}

function seatStore(): SeatStore {
  const seat = {
    memberId: 'm1',
    resumeToken: RESUME_TOKEN,
    displayName: 'Mina',
    savedAtMs: 0,
  }
  return {
    loadTabSeat: () => seat,
    loadLatestSeat: () => seat,
    saveSeat: () => {},
    claimSeatForTab: () => {},
    updateSeatDisplayName: () => {},
    forgetSeat: () => {},
  }
}

function seatedView(
  accountId: string | null,
  phase = 'lobby',
  matchCredit: MatchCreditView | null = phase === 'stats'
    ? { played: true, savedTo: accountId }
    : null,
) {
  return JSON.parse(
    JSON.stringify(
      makeView({
        phase,
        me: {
          memberId: 'm1',
          team: 'A',
          isHost: true,
          role: 'idle',
          accountId,
          matchCredit,
        },
      }),
    ),
  )
}

function accountClient(token: string | null) {
  const timers = new ManualTimers()
  const sockets: FakeSocket[] = []
  const tokens = new FakeAccountTokens(token)
  let seq = 0
  const client = new RoomClient(ROOM, {
    sessionId: 'tab-session-1',
    clientSeqStore: { load: () => seq, store: (value) => (seq = value) },
    seats: seatStore(),
    timers,
    now: timers.now,
    random: () => 0.5,
    lifecycle: null,
    accountTokens: tokens,
    createSocket: (url) => {
      const socket = new FakeSocket(url)
      sockets.push(socket)
      return socket
    },
    socketUrl: (room, session) => `ws://test/rooms/${room}/socket?s=${session}`,
  })
  const socket = () => {
    const last = sockets.at(-1)
    if (!last) throw new Error('no socket')
    return last
  }
  const bind = (accountId: string | null, phase = 'lobby') => {
    client.start()
    socket().open()
    const resume = socket().lastEnvelope()
    socket().receive(ack(resume.commandId, resume.clientSeq))
    socket().receive({
      type: 'room.snapshot',
      state: seatedView(accountId, phase),
    })
  }
  const links = () =>
    socket()
      .envelopes()
      .filter((envelope) => envelope.command.type === 'account.link')
  const toasts = () => client.getSnapshot().toasts.map((toast) => toast.message)
  return { client, tokens, timers, socket, bind, links, toasts }
}

test('unreadable-message errors from the room are not shown as toasts', () => {
  const ctx = accountClient(null)
  ctx.bind(null)
  ctx.socket().receive({
    type: 'protocol.error',
    code: 'BAD_COMMAND',
    message: 'Commands must be JSON.',
    retryable: false,
  })
  ctx.socket().receive({
    type: 'protocol.error',
    code: 'BAD_COMMAND',
    message: 'Commands are limited to 64 KiB.',
    retryable: false,
    details: { reason: 'message-too-large', maxBytes: 65_536 },
  })
  expect(ctx.toasts()).toEqual([])
  ctx.socket().receive({
    type: 'protocol.error',
    code: 'NOT_ALLOWED',
    message: 'Only the host can start the match.',
    retryable: false,
    commandId: 'long-gone-command',
  })
  expect(ctx.toasts()).toEqual(['Only the host can start the match.'])
})

test('signing out in another tab unlinks the open seat so later play is not recorded', async () => {
  const ctx = accountClient(MINA)
  ctx.bind('mina_42')
  expect(ctx.links()).toHaveLength(0)

  ctx.tokens.set(null)
  const [unlink] = ctx.links()
  expect(unlink?.command).toEqual({ type: 'account.link', accountToken: null })

  ctx.socket().receive(ack(unlink!.commandId, unlink!.clientSeq))
  ctx.socket().receive({ type: 'room.snapshot', state: seatedView(null) })
  await flushPromises()
  expect(ctx.toasts()).toContain('Signed out: this seat no longer saves stats.')
  ctx.socket().receive({ type: 'room.snapshot', state: seatedView(null) })
  expect(ctx.links()).toHaveLength(1)
})

test('a seat still linked after signing out while the room was closed is unlinked once', () => {
  const ctx = accountClient(null)
  ctx.bind('mina_42', 'drawing')
  expect(ctx.links().map((envelope) => envelope.command)).toEqual([
    { type: 'account.link', accountToken: null },
  ])
  ctx.socket().receive({
    type: 'room.snapshot',
    state: seatedView('mina_42', 'drawing'),
  })
  expect(ctx.links()).toHaveLength(1)
})

test('signing in elsewhere links a guest seat, and the sign-up form shares that request', async () => {
  const ctx = accountClient(null)
  ctx.bind(null, 'stats')
  expect(ctx.links()).toHaveLength(0)

  ctx.tokens.set(MINA)
  const explicit = ctx.client.actions.linkAccount(MINA)
  const links = ctx.links()
  expect(links.map((envelope) => envelope.command)).toEqual([
    { type: 'account.link', accountToken: MINA },
  ])

  ctx.socket().receive(ack(links[0]!.commandId, links[0]!.clientSeq))
  await expect(explicit).resolves.toBeUndefined()
  expect(ctx.toasts()).toEqual([])
  ctx.socket().receive({
    type: 'room.snapshot',
    state: seatedView('mina_42', 'stats'),
  })
  expect(ctx.toasts()).toContain(
    'Saved to @mina_42: this match is in your stats.',
  )
})

test('signing in on the final screen after joining late says only the next matches count', async () => {
  const ctx = accountClient(null)
  ctx.client.start()
  ctx.socket().open()
  const resume = ctx.socket().lastEnvelope()
  ctx.socket().receive(ack(resume.commandId, resume.clientSeq))
  ctx.socket().receive({
    type: 'room.snapshot',
    state: seatedView(null, 'stats', { played: false, savedTo: null }),
  })

  ctx.tokens.set(MINA)
  const [link] = ctx.links()
  ctx.socket().receive(ack(link!.commandId, link!.clientSeq))
  ctx.socket().receive({
    type: 'room.snapshot',
    state: seatedView('mina_42', 'stats', { played: false, savedTo: null }),
  })
  await flushPromises()
  expect(ctx.toasts()).toEqual([
    'Signed in as @mina_42: your next matches here will be saved.',
  ])
})

test('a refused link is not retried until the seat or the sign-in changes', async () => {
  const ctx = accountClient(MINA)
  ctx.bind(null)
  const [first] = ctx.links()
  expect(first?.command).toEqual({ type: 'account.link', accountToken: MINA })
  ctx.socket().receive({
    type: 'protocol.error',
    code: 'UNAUTHORIZED',
    message: 'That account session has expired. Log in again.',
    retryable: false,
    commandId: first!.commandId,
  })
  await flushPromises()
  expect(ctx.toasts()).toEqual([])
  ctx.socket().receive({ type: 'room.snapshot', state: seatedView(null) })
  expect(ctx.links()).toHaveLength(1)

  ctx.tokens.set(MINA_AGAIN)
  expect(ctx.links().at(-1)?.command).toEqual({
    type: 'account.link',
    accountToken: MINA_AGAIN,
  })
})

test('an unlink the room never answered is tried again at the next view', async () => {
  const ctx = accountClient(MINA)
  ctx.bind('mina_42')
  ctx.tokens.set(null)
  expect(ctx.links()).toHaveLength(1)

  ctx.timers.advance(DEFAULT_COMMAND_TIMEOUT_MS)
  await flushPromises()
  ctx.socket().receive({ type: 'room.snapshot', state: seatedView('mina_42') })
  expect(ctx.links().map((envelope) => envelope.command)).toEqual([
    { type: 'account.link', accountToken: null },
    { type: 'account.link', accountToken: null },
  ])
})

test('an unlink the room could not process is tried again after reconnecting', async () => {
  const ctx = accountClient(MINA)
  ctx.bind('mina_42')
  ctx.tokens.set(null)
  const [unlink] = ctx.links()
  ctx.socket().receive({
    type: 'protocol.error',
    code: 'INTERNAL',
    message: 'The room could not process this command. Try again.',
    retryable: true,
    commandId: unlink!.commandId,
  })
  await flushPromises()

  ctx.socket().serverClose(1006)
  ctx.timers.advance(60_000)
  ctx.socket().open()
  const resume = ctx.socket().lastEnvelope()
  ctx.socket().receive(ack(resume.commandId, resume.clientSeq))
  expect(ctx.links().map((envelope) => envelope.command)).toEqual([
    { type: 'account.link', accountToken: null },
  ])
})

test('switching accounts relinks the seat to the account now signed in', () => {
  const ctx = accountClient(MINA)
  ctx.bind('mina_42')
  ctx.tokens.set(null)
  ctx.tokens.set(OTTO)
  expect(ctx.links().map((envelope) => envelope.command)).toEqual([
    { type: 'account.link', accountToken: null },
    { type: 'account.link', accountToken: OTTO },
  ])
})

test('sign-in changes before the seat is bound wait for the handshake, and stop() unsubscribes', () => {
  const ctx = accountClient(MINA)
  ctx.client.start()
  ctx.tokens.set(null)
  ctx.socket().open()
  expect(
    ctx
      .socket()
      .envelopes()
      .map((envelope) => envelope.command.type),
  ).toEqual(['room.resume'])
  expect(ctx.tokens.listenerCount).toBe(1)
  ctx.client.stop()
  expect(ctx.tokens.listenerCount).toBe(0)
})

test('account link notices say what the room recorded for the seat', () => {
  const notice = (
    before: string | null,
    after: string | null,
    phase = 'lobby',
    credit?: MatchCreditView | null,
  ) =>
    accountLinkNotice(
      seatedView(before, phase, credit),
      seatedView(after, phase, credit),
    )
  expect(notice('mina_42', null)).toBe(
    'Signed out: this seat no longer saves stats.',
  )
  expect(notice(null, 'mina_42')).toBe(
    'Signed in as @mina_42: your matches here will be saved.',
  )
  expect(notice(null, 'mina_42', 'round-results')).toBe(
    'Saved to @mina_42: this match is in your stats.',
  )
  expect(
    notice(null, 'mina_42', 'stats', { played: true, savedTo: 'mina_42' }),
  ).toBe('Saved to @mina_42: this match is in your stats.')
  expect(
    notice(null, 'mina_42', 'stats', { played: false, savedTo: null }),
  ).toBe('Signed in as @mina_42: your next matches here will be saved.')
  expect(
    notice(null, 'otto', 'stats', { played: true, savedTo: 'mina_42' }),
  ).toBe(
    'Signed in as @otto: your next matches here will be saved. This one stays saved to @mina_42.',
  )

  const view = seatedView('mina_42', 'stats')
  expect(accountLinkNotice(view, view)).toBeNull()
  expect(accountLinkNotice(null, view)).toBeNull()
  expect(accountLinkNotice(makeView(), view)).toBeNull()
  const otherSeat = JSON.parse(JSON.stringify(seatedView(null)))
  otherSeat.me.memberId = 'm0'
  expect(accountLinkNotice(otherSeat, seatedView('mina_42'))).toBeNull()
})

test('drawing batches name their canvas, and a stale refusal is dropped quietly', async () => {
  const ctx = accountClient(null)
  ctx.client.start()
  ctx.socket().open()
  const resume = ctx.socket().lastEnvelope()
  ctx.socket().receive(ack(resume.commandId, resume.clientSeq))
  const drawing = seatedView(null, 'drawing')
  drawing.me.role = 'drawer'
  drawing.round = { number: 1, mine: { canvasId: 'm1-r1-A', canDraw: true } }
  ctx.socket().receive({ type: 'room.snapshot', state: drawing })

  ctx.client.actions.sendDrawing('m1-r1-A', [
    {
      type: 'stroke.begin',
      strokeId: 's1',
      point: { x: 0.2, y: 0.2 },
      style: { color: '#181713', width: 0.01, opacity: 1 },
    },
  ])
  ctx.client.canvasStore.flush()
  const batch = ctx.socket().lastEnvelope()
  expect(batch.command).toMatchObject({
    type: 'drawing.batch',
    canvasId: 'm1-r1-A',
  })

  ctx.socket().receive({
    type: 'protocol.error',
    code: 'STALE_CLIENT',
    message: 'That drawing was for a canvas that has ended.',
    retryable: false,
    commandId: batch.commandId,
  })
  await flushPromises()
  expect(ctx.client.canvasStore.hasUnsentOps()).toBe(false)
  expect(ctx.toasts()).toEqual([])
  expect(
    ctx
      .socket()
      .envelopes()
      .filter((envelope) => envelope.command.type === 'drawing.batch'),
  ).toHaveLength(1)
})

test('a history reset from the room makes the next snapshot of that canvas drop undo history', async () => {
  const ctx = accountClient(null)
  ctx.client.start()
  ctx.socket().open()
  const resume = ctx.socket().lastEnvelope()
  ctx.socket().receive(ack(resume.commandId, resume.clientSeq))
  const drawing = seatedView(null, 'drawing')
  drawing.me.role = 'drawer'
  drawing.round = { number: 1, mine: { canvasId: 'm1-r1-A', canDraw: true } }
  ctx.socket().receive({ type: 'room.snapshot', state: drawing })

  ctx.client.actions.sendDrawing('m1-r1-A', [
    {
      type: 'stroke.begin',
      strokeId: 's1',
      point: { x: 0.2, y: 0.2 },
      style: { color: '#181713', width: 0.01, opacity: 1 },
    },
    { type: 'stroke.end', strokeId: 's1', pointCount: 1 },
  ])
  ctx.client.canvasStore.flush()
  const batch = ctx.socket().lastEnvelope()
  ctx.socket().receive(ack(batch.commandId, batch.clientSeq))
  await flushPromises()
  const drawn = ctx.client.canvasStore.getSnapshot('m1-r1-A')
  expect(drawn.history.past).toHaveLength(1)
  const snapshot = domainEvent('canvas.snapshot', {
    canvasId: 'm1-r1-A',
    team: 'A',
    document: JSON.parse(JSON.stringify(drawn.document)),
  })

  ctx.socket().receive(snapshot)
  expect(ctx.client.canvasStore.getSnapshot('m1-r1-A')).toBe(drawn)

  ctx
    .socket()
    .receive(domainEvent('canvas.history.reset', { canvasId: 'm1-r1-B' }))
  ctx.socket().receive(snapshot)
  expect(ctx.client.canvasStore.getSnapshot('m1-r1-A')).toBe(drawn)

  ctx
    .socket()
    .receive(domainEvent('canvas.history.reset', { canvasId: 'm1-r1-A' }))
  ctx.socket().receive(snapshot)
  const reset = ctx.client.canvasStore.getSnapshot('m1-r1-A')
  expect(reset.document).toBe(drawn.document)
  expect(reset.history.past).toEqual([])
})

test('a guess still waiting when a teammate clears the card is not sent against the next card', async () => {
  const ctx = accountClient(null)
  ctx.client.start()
  ctx.socket().open()
  const resume = ctx.socket().lastEnvelope()
  ctx.socket().receive(ack(resume.commandId, resume.clientSeq))
  const showdownCard = (canvasId: string) => {
    const view = seatedView(null, 'showdown')
    view.me.role = 'guesser'
    view.showdown = { mine: { canvasId, canGuess: true, canDraw: false } }
    return view
  }
  const guesses = () =>
    ctx
      .socket()
      .envelopes()
      .filter((envelope) => envelope.command.type === 'guess.submit')
  ctx.socket().receive({
    type: 'room.snapshot',
    state: showdownCard('m1-sd-A-1'),
  })

  void ctx.client.actions.guess('apple')
  const waiting = ctx.client.actions.guess('banana')
  expect(guesses()).toHaveLength(1)

  ctx.socket().receive({
    type: 'room.snapshot',
    state: showdownCard('m1-sd-A-2'),
  })
  ctx.socket().receive(ack(guesses()[0]!.commandId, guesses()[0]!.clientSeq))
  await flushPromises()
  ctx.timers.advance(GUESS_SPACING_MS)
  await expect(waiting).resolves.toBeUndefined()

  void ctx.client.actions.guess('cherry')
  expect(guesses().map((envelope) => envelope.command)).toEqual([
    { type: 'guess.submit', text: 'apple' },
    { type: 'guess.submit', text: 'cherry' },
  ])
})

test('a verdict belongs to the card it was given for, not the next one', () => {
  const ctx = accountClient(null)
  ctx.client.start()
  ctx.socket().open()
  const resume = ctx.socket().lastEnvelope()
  ctx.socket().receive(ack(resume.commandId, resume.clientSeq))
  const showdownCard = (canvasId: string) => {
    const view = seatedView(null, 'showdown')
    view.showdown = { mine: { canvasId, canGuess: true, canDraw: false } }
    return view
  }
  ctx.socket().receive({
    type: 'room.snapshot',
    state: showdownCard('m1-sd-A-1'),
  })
  ctx
    .socket()
    .receive(
      domainEvent('guess.feedback', { text: 'apple', verdict: 'correct' }),
    )
  ctx.socket().receive({
    type: 'room.snapshot',
    state: showdownCard('m1-sd-A-2'),
  })

  const verdict = ctx.client.getSnapshot().lastFeedback
  expect(feedbackForCanvas(verdict, 'm1-sd-A-1')).toMatchObject({
    text: 'apple',
    verdict: 'correct',
  })
  expect(feedbackForCanvas(verdict, 'm1-sd-A-2')).toBeNull()
})

test('a guess resent after reconnecting is dropped when its card has gone', async () => {
  const ctx = accountClient(null)
  ctx.client.start()
  ctx.socket().open()
  const resume = ctx.socket().lastEnvelope()
  ctx.socket().receive(ack(resume.commandId, resume.clientSeq))
  const showdownCard = (canvasId: string) => {
    const view = seatedView(null, 'showdown')
    view.me.role = 'guesser'
    view.showdown = { mine: { canvasId, canGuess: true, canDraw: false } }
    return view
  }
  ctx.socket().receive({
    type: 'room.snapshot',
    state: showdownCard('m1-sd-A-1'),
  })
  const unanswered = ctx.client.actions.guess('apple')

  ctx.socket().serverClose(1006)
  ctx.timers.advance(1_000)
  ctx.socket().open()
  const secondResume = ctx.socket().lastEnvelope()
  ctx.socket().receive(ack(secondResume.commandId, secondResume.clientSeq))
  ctx.socket().receive({
    type: 'room.snapshot',
    state: showdownCard('m1-sd-A-2'),
  })

  await expect(unanswered).resolves.toBeUndefined()
  expect(
    ctx
      .socket()
      .envelopes()
      .map((envelope) => envelope.command.type),
  ).toEqual(['room.resume'])
})

test('ink the rate limit refused stays unsent until the room takes the same batch', async () => {
  const ctx = accountClient(null)
  ctx.client.start()
  ctx.socket().open()
  const resume = ctx.socket().lastEnvelope()
  ctx.socket().receive(ack(resume.commandId, resume.clientSeq))
  const drawing = seatedView(null, 'drawing')
  drawing.me.role = 'drawer'
  drawing.round = { number: 1, mine: { canvasId: 'm1-r1-A', canDraw: true } }
  ctx.socket().receive({ type: 'room.snapshot', state: drawing })

  ctx.client.actions.sendDrawing('m1-r1-A', [
    {
      type: 'stroke.begin',
      strokeId: 's1',
      point: { x: 0.2, y: 0.2 },
      style: { color: '#181713', width: 0.01, opacity: 1 },
    },
  ])
  ctx.client.canvasStore.flush()
  const refused = ctx.socket().lastEnvelope()
  ctx.socket().receive({
    type: 'protocol.error',
    code: 'RATE_LIMITED',
    message: 'Too many actions at once. Wait a moment and try again.',
    retryable: true,
    commandId: refused.commandId,
    details: { retryAfterMs: 34 },
  })
  await flushPromises()
  expect(ctx.client.canvasStore.hasUnsentOps('m1-r1-A')).toBe(true)

  ctx.timers.advance(34)
  const resent = ctx.socket().lastEnvelope()
  expect(resent.commandId).toBe(refused.commandId)
  expect(resent.command).toEqual(refused.command)
  ctx.socket().receive(ack(resent.commandId, resent.clientSeq))
  await flushPromises()
  expect(ctx.client.canvasStore.hasUnsentOps('m1-r1-A')).toBe(false)
})

test('a "seen it" swap the room accepts makes the word strict guest memory', async () => {
  installMemoryStorage()
  const ctx = accountClient(null)
  ctx.bind(null, 'word-draft')

  const refused = ctx.client.actions.replaceWord('food/pizza', 'seen-before')
  const first = ctx.socket().lastEnvelope()
  ctx.socket().receive({
    type: 'protocol.error',
    code: 'NOT_ALLOWED',
    message: 'No swaps left.',
    retryable: false,
    commandId: first.commandId,
  })
  await expect(refused).rejects.toThrow('No swaps left.')
  expect(getWordHistory()).toEqual({ avoid: [], soft: [] })

  const unknown = ctx.client.actions.replaceWord(
    'animals/axolotl',
    'unknown-definition',
  )
  const second = ctx.socket().lastEnvelope()
  ctx.socket().receive(ack(second.commandId, second.clientSeq))
  await unknown

  const seen = ctx.client.actions.replaceWord('animals/cat', 'seen-before')
  const third = ctx.socket().lastEnvelope()
  ctx.socket().receive(ack(third.commandId, third.clientSeq))
  await seen
  await flushPromises()
  expect(getWordHistory()).toEqual({ avoid: ['animals/cat'], soft: [] })
})
