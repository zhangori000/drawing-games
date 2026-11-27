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
