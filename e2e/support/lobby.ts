import { expect, type Page } from '@playwright/test'

/** Settings live in a sheet behind one button in the lobby. */
export async function openSettingsSheet(page: Page) {
  const sheet = page.getByTestId('settings-sheet')
  if (!(await sheet.isVisible())) {
    await page.getByTestId('open-settings').click()
  }
  await expect(sheet).toBeVisible({ timeout: 30_000 })
}

/** The sheet covers the lobby, so close it before tapping lobby buttons. */
export async function closeSettingsSheet(page: Page) {
  const sheet = page.getByTestId('settings-sheet')
  if (await sheet.isVisible()) {
    await sheet.getByRole('button', { name: 'Done' }).click()
  }
  await expect(sheet).toBeHidden()
}

/** Opens the sheet and every collapsible group in it. */
export async function openEveryLobbySettingsSection(page: Page) {
  await openSettingsSheet(page)
  const sections = page.getByTestId('settings-sheet').locator('details')
  await expect(sections.first()).toBeVisible({ timeout: 30_000 })
  await sections.evaluateAll((elements) => {
    for (const element of elements) {
      ;(element as HTMLDetailsElement).open = true
    }
  })
}

/** Adds words in "This room's words"; a list may still carry |easy tags. */
export async function addRoomWords(page: Page, words: readonly string[]) {
  await openEveryLobbySettingsSection(page)
  const input = page.getByRole('textbox', { name: 'Add a word' })
  await input.fill(words.join(', '))
  await input.press('Enter')
}

/**
 * New rooms mix Normal and Frenzy rounds, and the mouse picks one at random.
 * Frenzy has no word picking, so a test that walks through a normal round
 * asks for Normal rounds only. Only the host can change it.
 */
export async function useNormalRoundsIfHost(page: Page) {
  if ((await page.getByTestId('lobby-start').count()) === 0) return
  await openEveryLobbySettingsSection(page)
  const normal = page
    .getByTestId('settings-sheet')
    .getByRole('radiogroup', { name: 'Game mode' })
    .getByRole('radio', { name: 'Normal', exact: true })
  await normal.click()
  await expect(normal).toHaveAttribute('aria-checked', 'true')
  await closeSettingsSheet(page)
}

/** Types a name into the join form once the form is ready to keep it. */
export async function fillJoinName(page: Page, name: string) {
  const field = page.getByLabel('Your name')
  await expect(field).toBeVisible({ timeout: 30_000 })
  await expect(async () => {
    await field.fill(name)
    await expect(field).toHaveValue(name, { timeout: 1_000 })
  }).toPass({ timeout: 15_000 })
}
