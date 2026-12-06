import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'

import { PasswordWarningLine } from './password-warning-line'

test('shows one line linking to the Security block only while the password warning applies (decision 2)', () => {
  expect(
    renderToStaticMarkup(createElement(PasswordWarningLine, { warning: null })),
  ).toBe('')

  const leaked = renderToStaticMarkup(
    createElement(PasswordWarningLine, { warning: 'leaked' }),
  )
  expect(leaked).toContain('href="/account#security"')
  expect(leaked).toContain('Your password showed up in a data leak. Change it')
  expect(leaked).not.toContain('<button')

  expect(
    renderToStaticMarkup(
      createElement(PasswordWarningLine, { warning: 'too-short' }),
    ),
  ).toContain('Your password is short and easy to guess. Change it')
})
