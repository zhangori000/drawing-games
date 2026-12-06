import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'

import { AdminKeyTooShort } from './admin-key-too-short'

test('a key that is too short is explained on the page with both commands to run (decision 1)', () => {
  const html = renderToStaticMarkup(createElement(AdminKeyTooShort))
  expect(html).toContain('role="alert"')
  expect(html).toContain('That key is too short.')
  expect(html).toContain('32 or more characters')
  expect(html.indexOf('openssl rand -base64 32')).toBeGreaterThan(-1)
  expect(html.indexOf('openssl rand -base64 32')).toBeLessThan(
    html.indexOf(
      'pnpm --filter @drawing-games/realtime exec wrangler secret put ADMIN_KEY',
    ),
  )
  expect(html).toContain('paste it here')
})

test('each command wraps, so the whole of it shows on a phone (third review, R2-X6)', () => {
  const html = renderToStaticMarkup(createElement(AdminKeyTooShort))
  const codeClasses = [...html.matchAll(/<code class="([^"]*)"/g)].map(
    (match) => match[1] ?? '',
  )
  expect(codeClasses).toHaveLength(2)
  for (const classes of codeClasses) {
    expect(classes).not.toContain('nowrap')
    expect(classes).not.toContain('overflow-x')
    expect(classes).toContain('[overflow-wrap:anywhere]')
  }
})
