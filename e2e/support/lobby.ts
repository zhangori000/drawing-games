import { expect, type Page } from '@playwright/test'

export async function openEveryLobbySettingsSection(page: Page) {
  const sections = page.locator('details[data-settings-section]')
  await expect(sections.first()).toBeVisible({ timeout: 30_000 })
  await sections.evaluateAll((elements) => {
    for (const element of elements) {
      ;(element as HTMLDetailsElement).open = true
    }
  })
}
