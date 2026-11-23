import { expect, test, type Browser, type Page } from '@playwright/test'

/**
 * The live match screen against the real room server (wrangler on 8788)
 * and the Next dev server (3100), both started by playwright.config.ts.
 */

const PHASE_TIMEOUT = 90_000

type TeamName = 'Team 1' | 'Team 2'

test.describe.configure({ timeout: 240_000 })

test('practice: one player plays a round with bots from the home page', async ({
  page,
}) => {
  await createRoomFromHome(page, 'Practice with bots')
  await joinRoom(page, 'Ari')

  // Practice adds one teammate bot and two opponents, exactly once.
  const bots = page.locator('[data-testid="lobby-member"][data-kind="bot"]')
  await expect(bots).toHaveCount(3, { timeout: 15_000 })
  await expect(page).not.toHaveURL(/practice=1/)

  // Short match, set through the host's settings panel.
  await chooseSetting(page, 'Rounds', '2')
  await chooseSetting(page, 'Drawing time', '45s')
  await expect(page.getByTestId('lobby-start')).toBeEnabled()
  await page.getByTestId('lobby-start').click()

  // Round 1: act according to whichever role the room gave us.
  await playRound(page)
  await expectRoundResults(page)

  // The host may skip ahead; round 2 hands the pen to the other teammate.
  const next = page.getByRole('button', { name: 'Next round', exact: true })
  if (await next.isVisible())
    await next.click({ timeout: 5_000 }).catch(() => {})
  await playRound(page)
})

test('two players on one team: the guesser solves the drawer’s word', async ({
  browser,
}) => {
  const ari = await newPlayer(browser)
  const mina = await newPlayer(browser)
  try {
    const code = await createRoomFromHome(ari, 'Create a room')
    await joinRoom(ari, 'Ari', 'Team 1')

    await mina.goto(`/play/${code}`)
    await joinRoom(mina, 'Mina', 'Team 1')
    await expect(
      ari.getByRole('list', { name: 'Team 1 players' }).getByText('Mina'),
    ).toBeVisible()

    await addBots(ari, 'Team 2', 2)
    await mina.getByTestId('lobby-ready').click()
    await expect(ari.getByTestId('lobby-start')).toBeEnabled({
      timeout: 15_000,
    })
    await ari.getByTestId('lobby-start').click()

    // Ari joined first, so Ari draws for Team 1 in round 1, and at 0–0 Team 1
    // picks the one word both teams draw.
    await expect(
      mina.getByRole('heading', {
        name: /Ari is picking the word for both teams/,
      }),
    ).toBeVisible({
      timeout: PHASE_TIMEOUT,
    })
    await pickFirstCard(ari)
    const term = await waitForDrawing(ari)
    expect(term.length).toBeGreaterThan(0)
    // The guesser never sees the word.
    await expect(mina.getByTestId('drawer-word')).toHaveCount(0)

    await drawStrokes(ari, 2)
    // Ink shows on the drawer's paper and streams to the teammate's.
    await expect.poll(() => inkedPixels(ari)).toBeGreaterThan(0)
    await expect.poll(() => inkedPixels(mina)).toBeGreaterThan(0)
    const input = mina.getByLabel('Your guess')
    await expect(input).toBeEnabled({ timeout: PHASE_TIMEOUT })
    // Guesses sent faster than the room's 400 ms rate limit are queued and
    // delivered in order, never rejected and lost.
    for (const guess of ['zqxone', 'zqxtwo', term]) {
      await input.fill(guess)
      await input.press('Enter')
      await expect(input).toHaveValue('')
    }

    await expect(mina.getByTestId('solved-banner')).toContainText('You got it!')
    await expect(ari.getByTestId('guess-feed')).toContainText('zqxone')
    await expect(ari.getByTestId('guess-feed')).toContainText('zqxtwo')
    await expect(ari.getByTestId('solved-banner')).toContainText(
      'Mina guessed it!',
    )
    await expect(ari.getByTestId('guess-feed')).toContainText(
      'Mina guessed it!',
    )
  } finally {
    await ari.context().close()
    await mina.context().close()
  }
})

test('one shared word: Team 1’s drawer picks it, and Team 2’s drawer draws it too', async ({
  browser,
}) => {
  const ari = await newPlayer(browser)
  const theo = await newPlayer(browser)
  try {
    const code = await createRoomFromHome(ari, 'Create a room')
    await joinRoom(ari, 'Ari', 'Team 1')
    await theo.goto(`/play/${code}`)
    await joinRoom(theo, 'Theo', 'Team 2')
    await expect(
      ari.getByRole('list', { name: 'Team 2 players' }).getByText('Theo'),
    ).toBeVisible()
    await addBots(ari, 'Team 1', 1)
    await addBots(ari, 'Team 2', 1)
    await expect(
      theo.getByRole('switch', { name: /Same word for both teams/ }),
    ).toHaveAttribute('aria-checked', 'true')
    await theo.getByTestId('lobby-ready').click()
    await expect(ari.getByTestId('lobby-start')).toBeEnabled({
      timeout: 15_000,
    })
    await ari.getByTestId('lobby-start').click()

    // 0–0, so Team 1 picks; Team 2's drawer has no cards of their own and
    // watches Ari's instead.
    await expect(theo.getByTestId('shared-word-waiting')).toBeVisible({
      timeout: PHASE_TIMEOUT,
    })
    await expect(
      theo.getByRole('heading', {
        name: /Ari \(Team 1\) is picking the word for both teams/,
      }),
    ).toBeVisible()
    await expect(theo.getByTestId('draft-card')).toHaveCount(0)
    // Both screens name both drawers.
    await expect(ari.getByTestId('round-roles-B')).toContainText('Theo')
    await expect(theo.getByTestId('round-roles-A')).toContainText('Ari')
    const watched = theo.getByTestId('shared-word-card')
    await expect(watched).toHaveCount(3)
    const considering = theo.getByTestId('shared-word-considering')
    await expect(considering).toHaveText('Ari hasn’t chosen yet')
    // The cards show once, in the watch view (not again as "opponent cards").
    await expect(
      theo.getByText('You won’t see which one they pick.', { exact: false }),
    ).toHaveCount(0)

    // Ari taps a card: Theo sees it highlighted, live, before the lock-in.
    await ari
      .getByTestId('draft-card')
      .nth(1)
      .getByRole('button', { name: /^Pick / })
      .click()
    await expect(watched.nth(1)).toHaveAttribute('data-highlighted', '')
    await expect(considering).toHaveText(/^Ari is looking at “.+”$/)
    const highlighted = /“(.+)”/.exec(await considering.innerText())?.[1]
    await expect(theo.getByTestId('draft-card')).toHaveCount(0)

    await ari.getByRole('button', { name: /^Lock in / }).click()
    const term = await waitForDrawing(ari)
    expect(term).toBe(highlighted)
    expect(await waitForDrawing(theo)).toBe(term)
    await expect(theo.getByTestId('shared-word-note')).toHaveText(
      'Team 1 picked this word for both teams.',
    )
  } finally {
    await ari.context().close()
    await theo.context().close()
  }
})

test('the host’s custom words stay hidden from everyone else', async ({
  browser,
}) => {
  const ari = await newPlayer(browser)
  const mina = await newPlayer(browser)
  const words = [
    'kite',
    'lighthouse',
    'snowman',
    'cactus',
    'volcano',
    'pirate ship',
    'banana',
    'rocket',
  ]
  try {
    const code = await createRoomFromHome(ari, 'Create a room')
    await joinRoom(ari, 'Ari', 'Team 1')
    const area = ari.getByLabel('Custom words')
    await area.fill(words.join(', '))
    await area.blur()
    await ari.getByRole('switch', { name: /Use only my words/ }).click()
    await expect(
      ari.getByRole('switch', { name: /Use only my words/ }),
    ).toHaveAttribute('aria-checked', 'true')

    await mina.goto(`/play/${code}`)
    await joinRoom(mina, 'Mina', 'Team 2')
    // Mina learns how many words there are, never which.
    await expect(mina.getByTestId('custom-word-count')).toHaveText(
      /8 custom words/,
    )
    const minaText = await mina.locator('body').innerText()
    for (const word of words) expect(minaText).not.toContain(word)

    // Eight words cannot cover six rounds without repeats: everyone is told.
    await expect(mina.getByTestId('repeat-warning')).toContainText(
      'from round 2',
    )
    await chooseSetting(ari, 'Rounds', '2')
    // Swaps and draft visibility live under the collapsed Advanced settings.
    await openAdvancedSettings(ari)
    await chooseSetting(ari, 'Word swaps per turn', '0')
    await expect(mina.getByTestId('repeat-warning')).toHaveCount(0)
    await expect(
      mina.getByText('A word drawn in this room is not used again.'),
    ).toBeVisible()
    // Players see how many advanced settings the host changed.
    await expect(mina.getByTestId('advanced-settings')).toContainText(
      '1 change',
    )

    // With one shared word the other team never sees the words on offer, so
    // "Words and swaps" keeps the guessers' hints. With each team picking
    // its own word, showing the other team the words switches the hints off.
    await openAdvancedSettings(mina)
    await expect(mina.getByTestId('clues-off')).toHaveCount(0)
    await chooseSetting(
      ari,
      'What the other team sees while you pick',
      'Words and swaps',
    )
    await expect(mina.getByTestId('clues-off')).toHaveCount(0)
    const shared = ari.getByRole('switch', { name: /Same word for both teams/ })
    await shared.click()
    await expect(shared).toHaveAttribute('aria-checked', 'false')
    await expect(mina.getByTestId('clues-off')).toBeVisible()
  } finally {
    await ari.context().close()
    await mina.context().close()
  }
})

test('tagged custom words draft like rated cards, and a missed pick is explained', async ({
  page,
}) => {
  await createRoomFromHome(page, 'Practice with bots')
  await joinRoom(page, 'Ari')
  const area = page.getByLabel('Custom words')
  await area.fill(
    [
      'kite|easy',
      'sock|easy',
      'drum|easy',
      'submarine | HARD',
      'telescope|hard',
      'chandelier|hard',
      'pizza night',
      'road trip',
      'snow day',
      'typo|huge',
    ].join('\n'),
  )
  await expect(page.getByText('1 entry skipped')).toBeVisible()
  await area.blur()
  await page.getByRole('switch', { name: /Use only my words/ }).click()
  await expect(
    page.getByRole('switch', { name: /Use only my words/ }),
  ).toHaveAttribute('aria-checked', 'true')
  await chooseSetting(page, 'Rounds', '2')
  await expect(page.getByTestId('lobby-start')).toBeEnabled({ timeout: 15_000 })
  // The room has the list now, and the box still holds the host's text: the
  // skipped entry stays there to be fixed, and the note still names it.
  await expect(area).toHaveValue(/typo\|huge/)
  await expect(page.getByTestId('custom-words-note')).toContainText(
    '9 words · up to 300 · 1 entry skipped (tag with |easy, |medium or |hard: “typo|huge”)',
  )
  await page.getByTestId('lobby-start').click()

  // Ari joined before the bots, so Ari drafts for Team 1: one easy, one
  // untagged ("Custom", scored like medium) and one hard card, and no
  // "What's this?" because the host's words have no definitions.
  const cards = page.getByTestId('draft-card')
  await expect(cards).toHaveCount(3, { timeout: PHASE_TIMEOUT })
  await expect(cards.filter({ hasText: 'Easy' })).toHaveCount(1)
  await expect(cards.filter({ hasText: '+400 pts' })).toHaveCount(1)
  await expect(cards.filter({ hasText: '+200 pts' })).toContainText('Custom')
  await expect(cards.filter({ hasText: 'Medium' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'What’s this?' })).toHaveCount(
    0,
  )
  await expect(
    page.getByText('These are the host’s own words', { exact: false }),
  ).toBeVisible()

  // Let the draft clock run out: the room picks, and says so.
  await expect(
    page.getByRole('status').filter({ hasText: 'Time’s up! We picked' }),
  ).toBeVisible({ timeout: PHASE_TIMEOUT })
  await expect(page.getByTestId('auto-picked-note')).toHaveText(
    'Time ran out, so we picked this card for you.',
  )
  await expect(page.getByRole('button', { name: 'What’s this?' })).toHaveCount(
    0,
  )
})

test('a drawer who leaves mid-draft hands the pick over, and the teammate is told why', async ({
  browser,
}) => {
  const max = await newPlayer(browser)
  const ben = await newPlayer(browser)
  try {
    const code = await createRoomFromHome(max, 'Create a room')
    await joinRoom(max, 'Max', 'Team 1')
    await ben.goto(`/play/${code}`)
    await joinRoom(ben, 'Ben', 'Team 1')
    await addBots(max, 'Team 2', 2)
    await ben.getByTestId('lobby-ready').click()
    await expect(max.getByTestId('lobby-start')).toBeEnabled({
      timeout: 15_000,
    })
    await max.getByTestId('lobby-start').click()

    // Max joined first, so Max drafts for Team 1; then Max leaves.
    await expect(max.getByTestId('draft-card').first()).toBeVisible({
      timeout: PHASE_TIMEOUT,
    })
    await expect(
      ben.getByRole('heading', {
        name: /Max is picking the word for both teams/,
      }),
    ).toBeVisible()
    await max.getByRole('button', { name: 'Leave room' }).first().click()
    await max
      .getByRole('dialog')
      .getByRole('button', { name: 'Leave room' })
      .click()

    // Ben gets the same draft, with a notice explaining the switch.
    await expect(ben.getByTestId('draft-card').first()).toBeVisible()
    await expect(
      ben.getByRole('status').filter({ hasText: 'Max left the room.' }),
    ).toContainText('You’re picking the word for both teams now.')
  } finally {
    await max.context().close()
    await ben.context().close()
  }
})

test('the host confirms a removal; the removed player sees the removed screen and can join again', async ({
  browser,
}) => {
  const ari = await newPlayer(browser)
  const theo = await newPlayer(browser)
  try {
    const code = await createRoomFromHome(ari, 'Create a room')
    await joinRoom(ari, 'Ari', 'Team 1')
    await theo.goto(`/play/${code}`)
    await joinRoom(theo, 'Theo', 'Team 2')
    await expect(
      ari.getByRole('list', { name: 'Team 2 players' }).getByText('Theo'),
    ).toBeVisible()

    // One tap only asks: "Keep" leaves Theo in the room.
    const moon = ari.getByRole('list', { name: 'Team 2 players' })
    await ari.getByRole('button', { name: 'Remove Theo' }).click()
    const dialog = ari.getByRole('dialog', { name: 'Remove Theo?' })
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: 'Keep' }).click()
    await expect(dialog).toBeHidden()
    await expect(moon.getByText('Theo')).toBeVisible()
    await expect(theo.getByTestId('room-code')).toBeVisible()

    await ari.getByRole('button', { name: 'Remove Theo' }).click()
    await dialog.getByRole('button', { name: 'Remove', exact: true }).click()
    await expect(moon.getByText('Theo')).toHaveCount(0)

    // Close 4003: a terminal screen, not a reconnect loop.
    await expect(
      theo.getByRole('heading', { name: 'You’re not in this room anymore' }),
    ).toBeVisible()
    await expect(theo.getByText('The host removed you')).toBeVisible()
    await expect(theo.getByText('Reconnecting')).toHaveCount(0)

    await theo.getByRole('button', { name: 'Join again' }).click()
    await joinRoom(theo, 'Theo', 'Team 2')
    await expect(
      ari.getByRole('list', { name: /players$/ }).getByText('Theo'),
    ).toBeVisible()
  } finally {
    await ari.context().close()
    await theo.context().close()
  }
})

test('players hear when their turn partner is offline, since the clock keeps running', async ({
  browser,
}) => {
  const ari = await newPlayer(browser)
  const mina = await newPlayer(browser)
  try {
    const code = await createRoomFromHome(ari, 'Create a room')
    await joinRoom(ari, 'Ari', 'Team 1')
    await mina.goto(`/play/${code}`)
    await joinRoom(mina, 'Mina', 'Team 1')
    await addBots(ari, 'Team 2', 2)
    await mina.getByTestId('lobby-ready').click()
    await expect(ari.getByTestId('lobby-start')).toBeEnabled({
      timeout: 15_000,
    })
    await ari.getByTestId('lobby-start').click()

    // Ari joined first, so Ari draws and Mina guesses.
    await pickFirstCard(ari)
    await waitForDrawing(ari)
    const input = mina.getByLabel('Your guess')
    await expect(input).toBeEnabled({ timeout: PHASE_TIMEOUT })
    const feed = ari.getByRole('region', { name: 'Team guesses' })
    await expect(feed).not.toContainText('Nobody on your team is online')

    // Mina's tab goes away: Ari is told nobody can guess right now.
    await mina.goto('about:blank')
    await expect(feed).toContainText(
      'Nobody on your team is online to guess right now.',
    )

    // Mina comes back to the same seat; the note goes away.
    await mina.goto(`/play/${code}`)
    await expect(input).toBeEnabled({ timeout: 30_000 })
    await expect(feed).not.toContainText('Nobody on your team is online')

    // Ari's browser closes: Mina is told why the drawing stopped.
    await ari.context().close()
    await expect(mina.getByTestId('drawer-notice')).toHaveText(
      'Ari lost connection',
    )
    await expect(mina.getByTestId('guess-dock').getByRole('status')).toHaveText(
      'Ari lost connection. Waiting for them to come back.',
    )
  } finally {
    await ari.context().close()
    await mina.context().close()
  }
})

test('practice: a lone player forfeits mid-drawing after confirming', async ({
  page,
}) => {
  await createRoomFromHome(page, 'Practice with bots')
  await joinRoom(page, 'Ari')
  // No forfeit in the lobby.
  await expect(page.getByTestId('forfeit-button')).toHaveCount(0)
  await page.getByTestId('lobby-start').click()
  await playRound(page)

  const forfeit = page.getByTestId('forfeit-button')
  await forfeit.click()
  const dialog = page.getByRole('dialog', { name: 'Forfeit the match?' })
  await expect(dialog).toContainText('The match ends now and Team 2 wins.')
  // Keep playing changes nothing.
  await dialog.getByRole('button', { name: 'Keep playing' }).click()
  await expect(dialog).toBeHidden()
  await expect(forfeit).toBeVisible()

  await forfeit.click()
  await page.getByTestId('forfeit-confirm').click()
  await expect(page.getByText('Team 1 forfeited.')).toBeVisible()
  await expect(
    page.getByRole('heading', { name: /Team 2 wins!/ }),
  ).toBeVisible()
})

test('two players on one team: a forfeit needs the teammate too', async ({
  browser,
}) => {
  const ari = await newPlayer(browser)
  const mina = await newPlayer(browser)
  try {
    const code = await createRoomFromHome(ari, 'Create a room')
    await joinRoom(ari, 'Ari', 'Team 1')
    await mina.goto(`/play/${code}`)
    await joinRoom(mina, 'Mina', 'Team 1')
    await addBots(ari, 'Team 2', 2)
    await mina.getByTestId('lobby-ready').click()
    await expect(ari.getByTestId('lobby-start')).toBeEnabled({
      timeout: 15_000,
    })
    await ari.getByTestId('lobby-start').click()
    // Ari draws round 1; forfeit straight from the word draft.
    await expect(ari.getByTestId('draft-card').first()).toBeVisible({
      timeout: PHASE_TIMEOUT,
    })

    await ari.getByTestId('forfeit-button').click()
    const dialog = ari.getByRole('dialog', { name: 'Forfeit the match?' })
    await expect(dialog).toContainText('if 2 of you agree')
    await ari.getByTestId('forfeit-confirm').click()
    await expect(ari.getByTestId('forfeit-prompt')).toContainText(
      'You asked to forfeit. Waiting for your team 1/2',
    )

    // Mina is asked, and the match goes on until she answers.
    const prompt = mina.getByTestId('forfeit-prompt')
    await expect(prompt).toContainText('Ari wants to forfeit 1/2')
    await expect(ari.getByText('Team 1 forfeited.')).toHaveCount(0)

    // "Keep playing" closes the vote for both of them.
    await prompt.getByRole('button', { name: 'Keep playing' }).click()
    await expect(prompt).toBeHidden()
    await expect(ari.getByTestId('forfeit-prompt')).toBeHidden()

    // Mina changes her mind from the top bar: both agree, Team 1 forfeits.
    await mina.getByTestId('forfeit-button').click()
    await mina.getByTestId('forfeit-confirm').click()
    for (const player of [ari, mina]) {
      await expect(player.getByText('Team 1 forfeited.')).toBeVisible()
    }
  } finally {
    await ari.context().close()
    await mina.context().close()
  }
})

/* --------------------------------- steps ---------------------------------- */

test('joining asks for a name, then shows each team live, and a tap on a team joins it', async ({
  browser,
}) => {
  const ari = await newPlayer(browser)
  const mina = await newPlayer(browser)
  try {
    const code = await createRoomFromHome(ari, 'Create a room')
    await joinRoom(ari, 'Ari', 'Team 1')

    // An invite link asks for the name alone first; the teams come next.
    await mina.goto(`/play/${code}`)
    await expect(
      mina.getByRole('heading', { name: 'Join the room' }),
    ).toBeVisible({ timeout: 30_000 })
    const sun = mina.getByRole('list', { name: 'Team 1 players' })
    const moon = mina.getByRole('list', { name: 'Team 2 players' })
    await expect(sun).toHaveCount(0)
    await mina.getByLabel('Your name').fill('Mina')
    await mina.getByRole('button', { name: 'Continue' }).click()
    await expect(
      mina.getByRole('heading', { name: 'Pick a team' }),
    ).toBeVisible()
    await expect(sun).toContainText('Ari', { timeout: 10_000 })
    await expect(moon).toContainText('Nobody yet')

    // A bot added in the lobby shows up without a reload.
    await addBots(ari, 'Team 2', 1)
    await expect(moon.getByText('Bot', { exact: true })).toBeVisible({
      timeout: 10_000,
    })

    // Tapping the Team 2 card itself (not only its button) joins Team 2.
    await moon.click()
    await expect(mina.getByTestId('room-code')).toBeVisible({
      timeout: 30_000,
    })
    await expect(
      ari.getByRole('list', { name: 'Team 2 players' }).getByText('Mina'),
    ).toBeVisible()

    // The creator of a new room gets both steps too, with the name kept;
    // Enter moves on to the teams.
    await ari.goto('/')
    await ari.getByRole('button', { name: 'Create a room' }).click()
    await ari.waitForURL(/\/play\/[A-Z0-9]{4,8}/, { timeout: 30_000 })
    await expect(
      ari.getByRole('heading', { name: 'Join the room' }),
    ).toBeVisible({ timeout: 30_000 })
    const name = ari.getByLabel('Your name')
    await expect(name).toHaveValue('Ari')
    await name.press('Enter')
    await ari.getByRole('button', { name: 'Join Team 1' }).click()
    await expect(
      ari.locator('[data-testid="lobby-member"]').filter({ hasText: '(you)' }),
    ).toContainText('Ari', { timeout: 30_000 })
  } finally {
    await ari.context().close()
    await mina.context().close()
  }
})

test('a code and a name on the home page go straight to the teams', async ({
  browser,
}) => {
  const ari = await newPlayer(browser)
  const mina = await newPlayer(browser)
  try {
    const code = await createRoomFromHome(ari, 'Create a room')
    await joinRoom(ari, 'Ari', 'Team 1')

    await mina.goto('/')
    const form = mina.getByRole('form', { name: 'Join a room' })
    const submit = form.getByRole('button', { name: 'Join', exact: true })
    await form.getByLabel('Room code').fill(code)
    // The name is asked for here, so the room does not have to.
    await submit.click()
    await expect(form.getByRole('alert')).toContainText('Type a name')
    await form.getByLabel('Your name').fill('Mina')
    await submit.click()

    await expect(
      mina.getByRole('heading', { name: 'Pick a team' }),
    ).toBeVisible({ timeout: 30_000 })
    await expect(mina.getByLabel('Your name')).toHaveCount(0)
    await expect(mina.getByText('Playing as Mina')).toBeVisible()
    await mina.getByRole('button', { name: 'Join Team 2' }).click()
    await expect(
      ari.getByRole('list', { name: 'Team 2 players' }).getByText('Mina'),
    ).toBeVisible({ timeout: 30_000 })
  } finally {
    await ari.context().close()
    await mina.context().close()
  }
})

async function newPlayer(browser: Browser): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  })
  return context.newPage()
}

async function createRoomFromHome(
  page: Page,
  kind: 'Create a room' | 'Practice with bots',
): Promise<string> {
  await page.goto('/')
  await page.getByRole('button', { name: kind }).click()
  await page.waitForURL(/\/play\/[A-Z0-9]{4,8}/, { timeout: 30_000 })
  const match = /\/play\/([A-Z0-9]{4,8})/.exec(page.url())
  if (!match?.[1]) throw new Error(`No room code in ${page.url()}`)
  return match[1]
}

/**
 * The name step, then the team step. A practice room has no team step (its
 * name step joins), so those calls pass no team.
 */
async function joinRoom(page: Page, name: string, team?: TeamName) {
  await expect(
    page.getByRole('heading', { name: 'Join the room' }),
  ).toBeVisible({ timeout: 30_000 })
  await page.getByLabel('Your name').fill(name)
  await page.getByRole('button', { name: 'Continue' }).click()
  if (team) await page.getByRole('button', { name: `Join ${team}` }).click()
  await expect(page.getByTestId('room-code')).toBeVisible({ timeout: 30_000 })
  await openSettings(page)
}

/** Opens every block of lobby settings (they start as closed rows). */
async function openSettings(page: Page) {
  await page
    .locator('details[data-settings-section]')
    .evaluateAll((sections) => {
      for (const section of sections) {
        ;(section as HTMLDetailsElement).open = true
      }
    })
}

/** Opens the lobby's collapsed "Advanced settings" section. */
async function openAdvancedSettings(page: Page) {
  const section = page.getByTestId('advanced-settings')
  if ((await section.getAttribute('open')) === null) {
    await section.locator('summary').click()
  }
  await expect(section).toHaveAttribute('open', '')
}

async function chooseSetting(page: Page, group: string, choice: string) {
  const radio = page
    .getByRole('radiogroup', { name: group })
    .getByRole('radio', { name: choice, exact: true })
  await radio.click()
  await expect(radio).toHaveAttribute('aria-checked', 'true')
}

async function addBots(page: Page, team: TeamName, count: number) {
  const button = page.getByRole('button', { name: `Add bot to ${team}` })
  const bots = page.locator('[data-testid="lobby-member"][data-kind="bot"]')
  for (let index = 0; index < count; index += 1) {
    const before = await bots.count()
    await button.click()
    await expect(bots).toHaveCount(before + 1)
  }
}

/**
 * Picks the first card. With one shared word a tap only highlights it (the
 * other drawer watches) and "Lock in" confirms it.
 */
async function pickFirstCard(page: Page) {
  const card = page.getByTestId('draft-card').first()
  await expect(card).toBeVisible({ timeout: PHASE_TIMEOUT })
  await card.getByRole('button', { name: /^Pick / }).click()
  await lockInIfShared(page)
}

/** Presses "Lock in" when the draft has one (a shared-word picker). */
async function lockInIfShared(page: Page) {
  const lockIn = page.getByRole('button', { name: /^Lock in / })
  if ((await lockIn.count()) > 0) await lockIn.click()
}

/** Waits for the drawing phase as the drawer; returns the secret word. */
async function waitForDrawing(page: Page): Promise<string> {
  await expect(
    page.getByRole('toolbar', { name: 'Drawing tools' }),
  ).toBeVisible({ timeout: PHASE_TIMEOUT })
  return (await page.getByTestId('drawer-word').innerText()).trim()
}

async function drawStrokes(page: Page, count: number) {
  const canvas = page.getByTestId('team-canvas').locator('canvas')
  const box = await canvas.boundingBox()
  if (!box) throw new Error('The canvas has no size')
  for (let stroke = 0; stroke < count; stroke += 1) {
    const y = box.y + box.height * (0.25 + stroke * 0.12)
    await page.mouse.move(box.x + box.width * 0.2, y)
    await page.mouse.down()
    for (let step = 1; step <= 8; step += 1) {
      await page.mouse.move(
        box.x + box.width * (0.2 + step * 0.07),
        y + step * 3,
      )
    }
    await page.mouse.up()
  }
}

/**
 * Drawer: pick a card (or wait for the other team's shared pick) and draw.
 * Guesser: a wrong guess, keyboard checks.
 */
async function playRound(page: Page) {
  const card = page.getByTestId('draft-card').first()
  // The screen's heading (the screen-reader announcement says it too).
  const waiting = page.getByRole('heading', {
    name: /is picking (your word|the word for both teams)/,
  })
  await expect(card.or(waiting)).toBeVisible({ timeout: PHASE_TIMEOUT })

  const drawsWithoutPicking = page.getByTestId('shared-word-waiting')
  if ((await card.isVisible()) || (await drawsWithoutPicking.isVisible())) {
    if (await card.isVisible()) await pickFirstCard(page)
    await waitForDrawing(page)
    // Bot teammates only guess once the drawer has a few strokes down.
    await drawStrokes(page, 4)
    return
  }
  await submitWrongGuess(page)
}

async function submitWrongGuess(page: Page) {
  const input = page.getByLabel('Your guess')
  await expect(input).toBeEnabled({ timeout: PHASE_TIMEOUT })
  const canvas = page.getByTestId('team-canvas').locator('canvas')
  const before = await canvas.boundingBox()
  await input.click()
  await input.fill('zqxjv')
  await input.press('Enter')
  await expect(
    page.getByTestId('guess-dock').getByRole('status'),
  ).toContainText('zqxjv')
  await expect(input).toBeFocused()
  await expect(input).toHaveValue('')
  const after = await canvas.boundingBox()
  expect(before).not.toBeNull()
  expect(after).not.toBeNull()
  expect(Math.abs((after?.y ?? 0) - (before?.y ?? 0))).toBeLessThanOrEqual(4)
  expect(
    Math.abs((after?.width ?? 0) - (before?.width ?? 0)),
  ).toBeLessThanOrEqual(4)
  expect(await documentScroll(page)).toBe(0)
}

async function expectRoundResults(page: Page) {
  await expect(page.getByTestId('round-winner')).toBeVisible({
    timeout: PHASE_TIMEOUT,
  })
  await expect(page.getByTestId('result-word')).toHaveCount(2)
  const scores = page.getByTestId('results-scores')
  await expect(scores).toContainText('Team 1')
  await expect(scores).toContainText(/\d/)
  await expect(page.getByTestId('top-scores')).toBeVisible()
}

/** Painted, non-white pixels on the main team canvas. */
async function inkedPixels(page: Page): Promise<number> {
  return page
    .getByTestId('team-canvas')
    .locator('canvas')
    .evaluate((node) => {
      if (!(node instanceof HTMLCanvasElement)) return 0
      const context = node.getContext('2d')
      if (!context) return 0
      const { data } = context.getImageData(0, 0, node.width, node.height)
      let count = 0
      for (let index = 0; index < data.length; index += 4) {
        const alpha = data[index + 3] ?? 0
        const red = data[index] ?? 255
        if (alpha > 0 && red < 128) count += 1
      }
      return count
    })
}

async function documentScroll(page: Page): Promise<number> {
  return page.evaluate(() =>
    Math.max(
      window.scrollY,
      document.scrollingElement?.scrollTop ?? 0,
      document.documentElement.scrollTop,
      document.body.scrollTop,
    ),
  )
}
