import { describe, expect, it, vi } from 'vitest'

import {
  MAX_CUSTOM_WORD_ENTRY_LENGTH,
  MAX_CUSTOM_WORD_LENGTH,
  MAX_DISPLAY_NAME_CODE_POINTS,
  PROTOCOL_VERSION,
  ROOM_DOMAIN_EVENT_NAMES,
  accountDisplayNameSchema,
  canvasHistoryResetPayloadSchema,
  canvasSnapshotPayloadSchema,
  commandEnvelopeV1Schema,
  drawingDocumentSchema,
  drawingOperationSchema,
  parseCommandEnvelopeV1,
  parseServerEventEnvelopeV1,
  MAX_COMMAND_MESSAGE_BYTES,
  messageTooLargeDetailsSchema,
  rateLimitDetailsSchema,
  roomSettingsPatchSchema,
  serverEventEnvelopeV1Schema,
  USAGE_LIMIT_NAMES,
  usageNoteSchema,
  usageTodaySchema,
  usernameSchema,
  type ClientCommand,
  type UsageNote,
  type UsageToday,
} from './index'

const envelopeFor = (command: ClientCommand) => ({
  version: PROTOCOL_VERSION,
  commandId: 'command_1',
  sessionId: 'session_1',
  roomCode: 'ABCD12',
  clientSeq: 1,
  lastRoomSeq: 0,
  command,
})

const usageTodayExample: UsageToday = {
  day: '2026-11-25',
  resetsAtMs: 1_795_651_200_000,
  matchesLeft: 6,
  limitedBy: 'doRequests',
  matchesToday: 2,
  matchesMeasured: 9,
  socketMessages: 24_800,
  socketMessagesPerRequest: 1,
  used: {
    rowsWritten: 9_100,
    rowsRead: 101_000,
    doRequests: 25_300,
    workerRequests: 310,
    gbSeconds: 192.0,
  },
  limits: {
    rowsWritten: 100_000,
    rowsRead: 5_000_000,
    doRequests: 100_000,
    workerRequests: 100_000,
    gbSeconds: 13_000,
  },
  perMatch: {
    rowsWritten: 4_480,
    rowsRead: 50_100,
    doRequests: 12_330,
    workerRequests: 150,
    gbSeconds: 96.2,
  },
}

describe('commandEnvelopeV1Schema', () => {
  it.each<ClientCommand>([
    { type: 'room.resume' },
    { type: 'room.join', displayName: 'Orien' },
    { type: 'draft.select', optionId: 'word_1' },
    { type: 'draft.seen', optionId: 'word_1' },
    {
      type: 'draft.replace',
      optionId: 'word_1',
      reason: 'seen-before',
    },
    {
      type: 'draft.replace',
      optionId: 'word_2',
      reason: 'unknown-definition',
    },
    { type: 'guess.submit', text: 'otter' },
    { type: 'hint.vote', hint: 'word-length', approve: true },
    {
      type: 'drawing.batch',
      operations: [
        {
          type: 'stroke.begin',
          strokeId: 'stroke_1',
          point: { x: 0.1, y: 0.2, pressure: 0.5 },
          style: { color: '#123ABC', width: 0.01, opacity: 1 },
        },
        {
          type: 'stroke.append',
          strokeId: 'stroke_1',
          startPointIndex: 1,
          points: [{ x: 0.2, y: 0.3 }],
        },
        { type: 'stroke.end', strokeId: 'stroke_1', pointCount: 2 },
      ],
    },
    { type: 'canvas.sync' },
    { type: 'surrender.vote', approve: true },
    { type: 'rematch.vote', mode: 'same-settings' },
  ])('accepts the supported command $type', (command) => {
    expect(parseCommandEnvelopeV1(envelopeFor(command)).command).toEqual(
      command,
    )
  })

  it("accepts a guest browser's soft and strict word memory on join, capped", () => {
    const join: ClientCommand = {
      type: 'room.join',
      displayName: 'Orien',
      recentWordIds: ['animals/cat'],
      recentAvoidIds: ['space-science/conveyor-belt'],
    }
    expect(parseCommandEnvelopeV1(envelopeFor(join)).command).toEqual(join)
    const tooMany = Array.from({ length: 301 }, (_, index) => `p/w${index}`)
    expect(
      commandEnvelopeV1Schema.safeParse(
        envelopeFor({ ...join, recentAvoidIds: tooMany }),
      ).success,
    ).toBe(false)
    expect(
      commandEnvelopeV1Schema.safeParse(
        envelopeFor({ ...join, recentAvoidIds: ['Not An Id'] }),
      ).success,
    ).toBe(false)
  })

  it('applies one code-point limit to join, rename and account display names', () => {
    const acceptsName = {
      join: (displayName: string) =>
        commandEnvelopeV1Schema.safeParse(
          envelopeFor({ type: 'room.join', displayName }),
        ).success,
      rename: (displayName: string) =>
        commandEnvelopeV1Schema.safeParse(
          envelopeFor({ type: 'member.rename', displayName }),
        ).success,
      account: (displayName: string) =>
        accountDisplayNameSchema.safeParse(displayName).success,
    }
    const longestEmojiName = '\u{1F3A8}'.repeat(MAX_DISPLAY_NAME_CODE_POINTS)
    const oneLetterTooLong = 'x'.repeat(MAX_DISPLAY_NAME_CODE_POINTS + 1)
    const oneEmojiTooLong = '\u{1F3A8}'.repeat(MAX_DISPLAY_NAME_CODE_POINTS + 1)

    for (const accepts of Object.values(acceptsName)) {
      expect(accepts('x'.repeat(MAX_DISPLAY_NAME_CODE_POINTS))).toBe(true)
      expect(accepts(longestEmojiName)).toBe(true)
      expect(accepts(oneLetterTooLong)).toBe(false)
      expect(accepts(oneEmojiTooLong)).toBe(false)
      expect(accepts('   ')).toBe(false)
    }
  })

  it('rejects unknown versions, extra fields, and zero client sequence numbers', () => {
    expect(
      commandEnvelopeV1Schema.safeParse({
        ...envelopeFor({ type: 'room.resume' }),
        version: 2,
      }).success,
    ).toBe(false)
    expect(
      commandEnvelopeV1Schema.safeParse({
        ...envelopeFor({ type: 'room.resume' }),
        clientSeq: 0,
      }).success,
    ).toBe(false)
    expect(
      commandEnvelopeV1Schema.safeParse({
        ...envelopeFor({ type: 'room.resume' }),
        unexpected: true,
      }).success,
    ).toBe(false)
  })

  it('rejects malformed drawing coordinates, styles, and empty appends', () => {
    expect(
      drawingOperationSchema.safeParse({
        type: 'stroke.begin',
        strokeId: 'stroke_1',
        point: { x: -0.01, y: 0.2 },
        style: { color: '#000000', width: 0.01, opacity: 1 },
      }).success,
    ).toBe(false)
    expect(
      drawingOperationSchema.safeParse({
        type: 'stroke.begin',
        strokeId: 'stroke_1',
        point: { x: 0.1, y: 0.2 },
        style: { color: 'black', width: 0.01, opacity: 1 },
      }).success,
    ).toBe(false)
    expect(
      drawingOperationSchema.safeParse({
        type: 'stroke.append',
        strokeId: 'stroke_1',
        startPointIndex: 1,
        points: [],
      }).success,
    ).toBe(false)
  })

  it('refuses a stroke id that would vanish from a parsed document', () => {
    const begin = (strokeId: string) => ({
      type: 'stroke.begin',
      strokeId,
      point: { x: 0.5, y: 0.5 },
      style: { color: '#000000', width: 0.01, opacity: 1 },
    })
    expect(drawingOperationSchema.safeParse(begin('__proto__')).success).toBe(
      false,
    )
    expect(drawingOperationSchema.safeParse(begin('constructor')).success).toBe(
      true,
    )

    const stroke = (id: string) => ({
      id,
      style: { color: '#000000', width: 0.01, opacity: 1 },
      points: [{ x: 0.5, y: 0.5 }],
    })
    const poisoned = JSON.parse(
      `{"strokesById":{"__proto__":${JSON.stringify(stroke('__proto__'))}},"strokeOrder":["__proto__"]}`,
    ) as unknown
    expect(drawingDocumentSchema.safeParse(poisoned).success).toBe(false)

    const harmless = drawingDocumentSchema.parse({
      strokesById: { constructor: stroke('constructor') },
      strokeOrder: ['constructor'],
    })
    expect(Object.keys(harmless.strokesById)).toEqual(['constructor'])
  })

  it('accepts a tap as one begin point followed by an end count of one', () => {
    const command: ClientCommand = {
      type: 'drawing.batch',
      operations: [
        {
          type: 'stroke.begin',
          strokeId: 'strawberry_seed_1',
          point: { x: 0.45, y: 0.55, pressure: 0.8 },
          style: { color: '#181713', width: 0.012, opacity: 1 },
        },
        {
          type: 'stroke.end',
          strokeId: 'strawberry_seed_1',
          pointCount: 1,
        },
      ],
    }

    expect(parseCommandEnvelopeV1(envelopeFor(command)).command).toEqual(
      command,
    )
  })

  it('carries an optional, well-formed canvas id on drawing batches', () => {
    const operations = [{ type: 'drawing.clear' as const }]
    const withCanvas: ClientCommand = {
      type: 'drawing.batch',
      canvasId: 'm1-sd-A-2',
      operations,
    }
    expect(parseCommandEnvelopeV1(envelopeFor(withCanvas)).command).toEqual(
      withCanvas,
    )
    const legacy: ClientCommand = { type: 'drawing.batch', operations }
    expect(parseCommandEnvelopeV1(envelopeFor(legacy)).command).toEqual(legacy)
    for (const canvasId of ['', 'm1 r1 A', 'x'.repeat(65), 7, null]) {
      expect(
        commandEnvelopeV1Schema.safeParse({
          ...envelopeFor(legacy),
          command: { type: 'drawing.batch', canvasId, operations },
        }).success,
      ).toBe(false)
    }
  })

  it('requires an explicit supported reason for a word replacement', () => {
    expect(
      commandEnvelopeV1Schema.safeParse({
        ...envelopeFor({ type: 'room.resume' }),
        command: { type: 'draft.replace', optionId: 'word_1' },
      }).success,
    ).toBe(false)
    expect(
      commandEnvelopeV1Schema.safeParse({
        ...envelopeFor({ type: 'room.resume' }),
        command: {
          type: 'draft.replace',
          optionId: 'word_1',
          reason: 'too-hard',
        },
      }).success,
    ).toBe(false)
  })

  it('accepts known round modes and refuses unknown or repeated modes', () => {
    const accepts = (roundModes: string[]) =>
      roomSettingsPatchSchema.safeParse({ roundModes }).success
    expect(accepts(['frenzy'])).toBe(true)
    expect(accepts(['normal', 'frenzy'])).toBe(true)
    expect(accepts(['frenzy', 'frenzy'])).toBe(false)
    expect(accepts(['dots'])).toBe(false)
    expect(accepts(['sprint'])).toBe(false)
    expect(accepts([])).toBe(false)
  })

  it('limits custom words by characters (code points), like the room', () => {
    const accepts = (customWords: string[]) =>
      roomSettingsPatchSchema.safeParse({ customWords }).success
    expect(accepts(['🎉'.repeat(MAX_CUSTOM_WORD_LENGTH)])).toBe(true)
    expect(accepts(['é'.repeat(MAX_CUSTOM_WORD_LENGTH), '  kite  '])).toBe(true)
    expect(accepts(['🎉'.repeat(MAX_CUSTOM_WORD_LENGTH + 1)])).toBe(false)
    expect(accepts(['y'.repeat(MAX_CUSTOM_WORD_LENGTH + 1)])).toBe(false)
    expect(accepts(['   '])).toBe(false)
  })

  it('does not count a difficulty tag toward a custom word’s length', () => {
    const accepts = (customWords: string[]) =>
      roomSettingsPatchSchema.safeParse({ customWords }).success
    const longest = 'y'.repeat(MAX_CUSTOM_WORD_LENGTH)
    expect(accepts([`${longest}|medium`, `${longest} | HARD`])).toBe(true)
    expect(accepts([`${longest}y|easy`])).toBe(false)
    expect(accepts([`${longest}|huge`])).toBe(false)
  })

  it('rejects a pathological custom word quickly instead of scanning it', () => {
    const longRunOfSpaces = `a${' '.repeat(64_000)}b`
    const startedAtMs = performance.now()
    const result = commandEnvelopeV1Schema.safeParse(
      envelopeFor({
        type: 'lobby.settings',
        patch: { customWords: [longRunOfSpaces] },
      }),
    )
    const elapsedMs = performance.now() - startedAtMs

    expect(result.success).toBe(false)
    expect(elapsedMs).toBeLessThan(50)
  })

  it('still accepts the longest custom word with a spaced-out difficulty tag', () => {
    const longestEntry = `  ${'\u{1F389}'.repeat(MAX_CUSTOM_WORD_LENGTH)}  |  Medium  `
    expect(longestEntry.length).toBeLessThanOrEqual(
      MAX_CUSTOM_WORD_ENTRY_LENGTH,
    )
    expect(
      roomSettingsPatchSchema.safeParse({ customWords: [longestEntry] })
        .success,
    ).toBe(true)
  })
})

describe('string length caps', () => {
  const resume = envelopeFor({ type: 'room.resume' })
  const inEnvelope = (command: unknown) => ({ ...resume, command })
  const stroke = (strokeId: string, color: string) =>
    inEnvelope({
      type: 'drawing.batch',
      operations: [
        {
          type: 'stroke.begin',
          strokeId,
          point: { x: 0.5, y: 0.5 },
          style: { color, width: 0.01, opacity: 1 },
        },
      ],
    })
  const parseEnvelope = (envelope: unknown) =>
    commandEnvelopeV1Schema.safeParse(envelope).success

  const patternedFields: Record<
    string,
    { readonly valid: string; readonly parse: (value: string) => boolean }
  > = {
    'command id': {
      valid: 'command_2',
      parse: (commandId) => parseEnvelope({ ...resume, commandId }),
    },
    'session id': {
      valid: 'session_2',
      parse: (sessionId) => parseEnvelope({ ...resume, sessionId }),
    },
    'room code': {
      valid: 'WXYZ99',
      parse: (roomCode) => parseEnvelope({ ...resume, roomCode }),
    },
    'resume token': {
      valid: 'resume-token-0123456789',
      parse: (resumeToken) =>
        parseEnvelope(inEnvelope({ type: 'room.resume', resumeToken })),
    },
    'word id': {
      valid: 'animals/otter',
      parse: (wordId) =>
        parseEnvelope(
          inEnvelope({
            type: 'room.join',
            displayName: 'Orien',
            recentWordIds: [wordId],
          }),
        ),
    },
    'member id': {
      valid: 'm_member-7',
      parse: (memberId) =>
        parseEnvelope(inEnvelope({ type: 'lobby.member.remove', memberId })),
    },
    'option id': {
      valid: 'food/pizza',
      parse: (optionId) =>
        parseEnvelope(inEnvelope({ type: 'draft.select', optionId })),
    },
    'pack id': {
      valid: 'space-science',
      parse: (packId) =>
        parseEnvelope(
          inEnvelope({ type: 'lobby.settings', patch: { packIds: [packId] } }),
        ),
    },
    'canvas id': {
      valid: 'm1-r3-B',
      parse: (canvasId) =>
        parseEnvelope(
          inEnvelope({
            type: 'drawing.batch',
            canvasId,
            operations: [{ type: 'drawing.clear' }],
          }),
        ),
    },
    'stroke id': {
      valid: 'stroke_77',
      parse: (strokeId) => parseEnvelope(stroke(strokeId, '#00ff00')),
    },
    'stroke colour': {
      valid: '#a1b2c3',
      parse: (color) => parseEnvelope(stroke('stroke_78', color)),
    },
    username: {
      valid: 'mina_42',
      parse: (username) => usernameSchema.safeParse(username).success,
    },
    'usage day': {
      valid: '2026-11-25',
      parse: (day) =>
        usageTodaySchema.safeParse({ ...usageTodayExample, day }).success,
    },
  }

  function stringsSeenByPatterns(parse: () => boolean): {
    readonly accepted: boolean
    readonly seen: readonly string[]
  } {
    const test = vi.spyOn(RegExp.prototype, 'test')
    const exec = vi.spyOn(RegExp.prototype, 'exec')
    try {
      const accepted = parse()
      const seen = [...test.mock.calls, ...exec.mock.calls].map(([input]) =>
        String(input),
      )
      return { accepted, seen }
    } finally {
      test.mockRestore()
      exec.mockRestore()
    }
  }

  it.each(Object.entries(patternedFields))(
    'never runs a pattern over an over-long %s',
    (_field, { valid, parse }) => {
      const wellFormed = stringsSeenByPatterns(() => parse(valid))
      expect(wellFormed.accepted).toBe(true)
      expect(wellFormed.seen).toContain(valid)

      const overLong = valid.repeat(5_000)
      const refused = stringsSeenByPatterns(() => parse(overLong))
      expect(refused.accepted).toBe(false)
      expect(refused.seen).not.toContain(overLong)
    },
  )
})

describe('serverEventEnvelopeV1Schema', () => {
  it.each([
    {
      type: 'command.ack' as const,
      commandId: 'command_1',
      clientSeq: 1,
      status: 'applied' as const,
    },
    {
      type: 'room.snapshot' as const,
      state: { phase: 'drawing', deadlineMs: 1_800_000_000_000 },
    },
    {
      type: 'domain.event' as const,
      name: 'guess.correct',
      payload: { playerId: 'player_1' },
    },
    {
      type: 'protocol.error' as const,
      code: 'STALE_CLIENT' as const,
      message: 'Resume from a fresh room snapshot',
      retryable: true,
      commandId: 'command_1',
    },
  ])('accepts server event $type', (event) => {
    const envelope = {
      version: PROTOCOL_VERSION,
      roomCode: 'ABCD12',
      roomSeq: 42,
      serverTimeMs: 1_800_000_000_000,
      event,
    }

    expect(parseServerEventEnvelopeV1(envelope)).toEqual(envelope)
  })

  it('carries a history reset for one canvas, as an event name older clients skip', () => {
    const payload = { canvasId: 'm1-r1-A' }
    expect(canvasHistoryResetPayloadSchema.parse(payload)).toEqual(payload)
    expect(
      canvasHistoryResetPayloadSchema.safeParse({ ...payload, team: 'A' })
        .success,
    ).toBe(false)
    expect(
      parseServerEventEnvelopeV1({
        version: PROTOCOL_VERSION,
        roomCode: 'ABCD12',
        roomSeq: 3,
        serverTimeMs: 1_800_000_000_000,
        event: {
          type: 'domain.event',
          name: ROOM_DOMAIN_EVENT_NAMES.canvasHistoryReset,
          payload,
        },
      }).event,
    ).toMatchObject({ name: 'canvas.history.reset', payload })
    expect(
      canvasSnapshotPayloadSchema.safeParse({
        canvasId: 'm1-r1-A',
        team: 'A',
        document: { strokesById: {}, strokeOrder: [] },
        resetHistory: true,
      }).success,
    ).toBe(false)
  })

  it('requires JSON-safe event payloads and rejects non-canonical room codes', () => {
    const result = serverEventEnvelopeV1Schema.safeParse({
      version: PROTOCOL_VERSION,
      roomCode: 'abcd12',
      roomSeq: 1,
      serverTimeMs: Date.now(),
      event: {
        type: 'domain.event',
        name: 'round.started',
        payload: { invalid: BigInt(1) },
      },
    })

    expect(result.success).toBe(false)
  })

  it('carries a retry delay on RATE_LIMITED errors', () => {
    const envelope = parseServerEventEnvelopeV1({
      version: PROTOCOL_VERSION,
      roomCode: 'ABCD12',
      roomSeq: 3,
      serverTimeMs: 1_800_000_000_000,
      event: {
        type: 'protocol.error',
        code: 'RATE_LIMITED',
        message: 'Too many actions at once. Wait a moment and try again.',
        retryable: true,
        commandId: 'command_1',
        details: { retryAfterMs: 200 },
      },
    })
    if (envelope.event.type !== 'protocol.error')
      throw new Error('expected an error')
    expect(rateLimitDetailsSchema.parse(envelope.event.details)).toEqual({
      retryAfterMs: 200,
    })
    expect(
      rateLimitDetailsSchema.safeParse({ retryAfterMs: 50, lane: 'drawing' })
        .success,
    ).toBe(true)
    expect(rateLimitDetailsSchema.safeParse({ retryAfterMs: 0 }).success).toBe(
      false,
    )
  })

  it('describes an oversized message, naming its command when known', () => {
    const envelope = parseServerEventEnvelopeV1({
      version: PROTOCOL_VERSION,
      roomCode: 'ABCD12',
      roomSeq: 3,
      serverTimeMs: 1,
      event: {
        type: 'protocol.error',
        code: 'BAD_COMMAND',
        message: 'Commands are limited to 64 KiB.',
        retryable: false,
        commandId: 'command_9',
        details: {
          reason: 'message-too-large',
          maxBytes: MAX_COMMAND_MESSAGE_BYTES,
        },
      },
    })
    if (envelope.event.type !== 'protocol.error')
      throw new Error('expected an error')
    expect(messageTooLargeDetailsSchema.parse(envelope.event.details)).toEqual({
      reason: 'message-too-large',
      maxBytes: 64 * 1024,
    })
    expect(
      messageTooLargeDetailsSchema.safeParse({ retryAfterMs: 50 }).success,
    ).toBe(false)
  })
})

describe('usageTodaySchema', () => {
  const example = usageTodayExample
  const accepts = (body: unknown) => usageTodaySchema.safeParse(body).success

  it('accepts the documented example unchanged', () => {
    expect(usageTodaySchema.parse(example)).toEqual(example)
  })

  it.each(USAGE_LIMIT_NAMES)('accepts %s as the tightest limit', (name) => {
    expect(accepts({ ...example, limitedBy: name })).toBe(true)
  })

  it('accepts zero matches left and zero usage', () => {
    expect(
      accepts({
        ...example,
        matchesLeft: 0,
        matchesToday: 0,
        matchesMeasured: 0,
        socketMessages: 0,
        used: {
          rowsWritten: 0,
          rowsRead: 0,
          doRequests: 0,
          workerRequests: 0,
          gbSeconds: 0,
        },
      }),
    ).toBe(true)
  })

  it('rejects extra keys at the top level and inside amounts', () => {
    expect(accepts({ ...example, cost: 0 })).toBe(false)
    expect(accepts({ ...example, used: { ...example.used, cpuMs: 1 } })).toBe(
      false,
    )
    expect(
      accepts({ ...example, perMatch: { ...example.perMatch, extra: 1 } }),
    ).toBe(false)
  })

  it('rejects missing keys', () => {
    const { perMatch: _perMatch, ...withoutPerMatch } = example
    expect(accepts(withoutPerMatch)).toBe(false)
    const { gbSeconds: _gbSeconds, ...usedWithoutGbSeconds } = example.used
    expect(accepts({ ...example, used: usedWithoutGbSeconds })).toBe(false)
  })

  it.each([
    'resetsAtMs',
    'matchesLeft',
    'matchesToday',
    'matchesMeasured',
    'socketMessages',
  ] as const)('rejects a negative or fractional %s', (key) => {
    expect(accepts({ ...example, [key]: -1 })).toBe(false)
    expect(accepts({ ...example, [key]: 1.5 })).toBe(false)
  })

  it.each(['used', 'limits', 'perMatch'] as const)(
    'rejects a negative or non-finite amount in %s',
    (key) => {
      for (const name of USAGE_LIMIT_NAMES) {
        expect(
          accepts({ ...example, [key]: { ...example[key], [name]: -0.1 } }),
        ).toBe(false)
        expect(
          accepts({
            ...example,
            [key]: { ...example[key], [name]: Number.POSITIVE_INFINITY },
          }),
        ).toBe(false)
      }
    },
  )

  it('rejects a socket message ratio below one', () => {
    expect(accepts({ ...example, socketMessagesPerRequest: 0 })).toBe(false)
    expect(accepts({ ...example, socketMessagesPerRequest: -1 })).toBe(false)
    expect(accepts({ ...example, socketMessagesPerRequest: 0.5 })).toBe(false)
  })

  it.each([
    '',
    '2026-11-5',
    '26-11-25',
    '2026/11/25',
    '2026-11-25T00:00:00Z',
    ' 2026-11-25',
  ])('rejects the day %j', (day) => {
    expect(accepts({ ...example, day })).toBe(false)
  })

  it('rejects an unknown or missing limitedBy', () => {
    expect(accepts({ ...example, limitedBy: 'socketMessages' })).toBe(false)
    expect(accepts({ ...example, limitedBy: 'RowsWritten' })).toBe(false)
    const { limitedBy: _limitedBy, ...withoutLimitedBy } = example
    expect(accepts(withoutLimitedBy)).toBe(false)
  })
})

describe('usageNoteSchema', () => {
  const note: UsageNote = {
    matchesLeft: usageTodayExample.matchesLeft,
    resetsAtMs: usageTodayExample.resetsAtMs,
  }
  const parse = (body: unknown) => usageNoteSchema.safeParse(body)

  it('reads the full /usage body and keeps only the two fields it needs', () => {
    expect(usageNoteSchema.parse(usageTodayExample)).toStrictEqual(note)
  })

  it('accepts and strips keys a newer server might add', () => {
    const result = parse({
      ...usageTodayExample,
      rowsDeleted: 3,
      limitedBy: 'cpuMs',
      used: { cpuMs: 1 },
    })
    expect(result.success).toBe(true)
    expect(result.data).toStrictEqual(note)
    expect(Object.keys(result.data ?? {}).sort()).toEqual([
      'matchesLeft',
      'resetsAtMs',
    ])
  })

  it('accepts a body that carries only the two fields', () => {
    expect(parse(note).data).toStrictEqual(note)
    expect(parse({ matchesLeft: 0, resetsAtMs: 0 }).success).toBe(true)
  })

  it.each(['matchesLeft', 'resetsAtMs'] as const)(
    'refuses a body without %s',
    (key) => {
      const { [key]: _removed, ...rest } = usageTodayExample
      expect(parse(rest).success).toBe(false)
      expect(parse({ ...usageTodayExample, [key]: undefined }).success).toBe(
        false,
      )
    },
  )

  it.each(['matchesLeft', 'resetsAtMs'] as const)('refuses a bad %s', (key) => {
    for (const value of [
      -1,
      1.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      '6',
      null,
      true,
    ]) {
      expect(parse({ ...usageTodayExample, [key]: value }).success).toBe(false)
    }
  })

  it.each([null, [], 'six', 6])('refuses the body %j', (body) => {
    expect(parse(body).success).toBe(false)
  })

  it('leaves the server schema strict', () => {
    expect(
      usageTodaySchema.safeParse({ ...usageTodayExample, rowsDeleted: 3 })
        .success,
    ).toBe(false)
  })
})
