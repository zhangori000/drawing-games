import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'

import { SecurityNotice } from './security-notice'

const notice = 'Password changed. Your other devices are signed out.'

test('the ways-in line follows the current methods, so it changes after a removal below (third review, R2-X4)', () => {
  const afterChange = renderToStaticMarkup(
    createElement(SecurityNotice, {
      notice,
      waysInLeftOf: { password: true, passkeys: 2, google: true },
    }),
  )
  expect(afterChange).toContain(
    'These can still sign in: your password, 2 passkeys and Google.',
  )

  // The owner removed one passkey and unlinked Google in the blocks below.
  const afterRemoval = renderToStaticMarkup(
    createElement(SecurityNotice, {
      notice,
      waysInLeftOf: { password: true, passkeys: 1, google: false },
    }),
  )
  expect(afterRemoval).toContain(
    'These can still sign in: your password and 1 passkey.',
  )
  expect(afterRemoval).not.toContain('2 passkeys')
  expect(afterRemoval).not.toContain('Google')
})

test('the line goes once only the password is left, and never shows without a recovery step', () => {
  const onlyPassword = renderToStaticMarkup(
    createElement(SecurityNotice, {
      notice,
      waysInLeftOf: { password: true, passkeys: 0, google: false },
    }),
  )
  expect(onlyPassword).toContain(notice)
  expect(onlyPassword).not.toContain('These can still sign in')

  const plainNotice = renderToStaticMarkup(
    createElement(SecurityNotice, {
      notice: 'Password added.',
      waysInLeftOf: null,
    }),
  )
  expect(plainNotice).not.toContain('These can still sign in')
})
