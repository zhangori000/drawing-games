import { expect, test } from '@playwright/test'

test('a room that was never created shows Room not found without retrying', async ({
  page,
}) => {
  const roomCode = 'NOROOM'
  const sockets: string[] = []
  page.on('websocket', (socket) => {
    if (socket.url().includes(`/rooms/${roomCode}/socket`)) {
      sockets.push(socket.url())
    }
  })

  await page.goto(`/play/${roomCode}`)
  await expect(page.getByText('Room not found')).toBeVisible({
    timeout: 15_000,
  })
  await expect(page.getByRole('link', { name: 'Back to home' })).toBeVisible()

  await page.waitForTimeout(3_000)
  expect(sockets).toHaveLength(1)
})
