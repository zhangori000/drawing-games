import { expect, test, type Page } from '@playwright/test'

/**
 * The browser's Back button (and a phone's edge swipe) must close what is
 * open, ask before leaving a room, and never reopen a room the player left.
 */
test.describe.configure({ timeout: 180_000 })

const leaveDialog = (page: Page) =>
  page.locator('dialog[open]').filter({ hasText: 'Leave the room?' })

async function createAndJoin(page: Page): Promise<string> {
  await page.goto('/')
  await page.getByRole('button', { name: 'Create a room' }).click()
  await page.waitForURL(/\/play\/[A-Z0-9]{4,8}/, { timeout: 30_000 })
  const code = /\/play\/([A-Z0-9]{4,8})/.exec(page.url())?.[1]
  if (!code) throw new Error(`No room code in ${page.url()}`)
  const name = page.getByLabel('Your name')
  await expect(name).toBeVisible({ timeout: 30_000 })
  await page.waitForLoadState('networkidle').catch(() => {})
  await expect(async () => {
    await name.fill('Ari')
    await expect(name).toHaveValue('Ari')
  }).toPass()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByTestId('room-code')).toBeVisible({ timeout: 30_000 })
  return code
}

test('Back closes sheets and dialogs, asks before leaving, and never reopens a room the player left', async ({
  page,
}) => {
  const code = await createAndJoin(page)
  const roomUrl = new RegExp(`/play/${code}$`)

  // The settings sheet closes and the player stays in the lobby.
  await page.getByTestId('open-settings').click()
  await expect(page.getByTestId('settings-sheet')).toBeVisible()
  await page.goBack()
  await expect(page.getByTestId('settings-sheet')).toBeHidden()
  await expect(page).toHaveURL(roomUrl)

  // Done leaves no extra entry behind: the next Back asks to leave.
  await page.getByTestId('open-settings').click()
  await page
    .getByTestId('settings-sheet')
    .getByRole('button', { name: 'Done' })
    .click()
  await expect(page.getByTestId('settings-sheet')).toBeHidden()

  // A dialog closes on Back.
  await page.getByRole('button', { name: 'Leave room' }).click()
  await expect(leaveDialog(page)).toBeVisible()
  await page.goBack()
  await expect(leaveDialog(page)).toBeHidden()
  await expect(page).toHaveURL(roomUrl)

  // Back in the lobby asks, every time, and Stay keeps the player here.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await page.goBack()
    await expect(leaveDialog(page)).toBeVisible()
    await expect(page).toHaveURL(roomUrl)
    await leaveDialog(page).getByRole('button', { name: 'Stay' }).click()
    await expect(leaveDialog(page)).toBeHidden()
  }

  // Leaving goes home, and Back from home does not reopen the room.
  await page.goBack()
  await leaveDialog(page).getByRole('button', { name: 'Leave room' }).click()
  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 })
  await page.goBack()
  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 })
  await expect(
    page.getByRole('heading', { name: 'Join the room' }),
  ).toHaveCount(0)
})
