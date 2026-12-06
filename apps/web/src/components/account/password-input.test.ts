import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'

import {
  NEW_PASSWORD_HINT,
  accountFormPasswordAutoComplete,
} from '@/lib/account/form-validation'
import { ONLY_WAY_IN_AFTER_BOX_TEXT } from '@/lib/account/security-text'

import { PasswordField, PasswordInput } from './password-input'
import { RemoveOtherWaysInBox } from './remove-other-ways-in-box'

const field = {
  id: 'pw',
  label: 'New password',
  value: 'correct-horsr-42',
  onChange: () => {},
} as const

test('a new password offers Show, and showing it puts the typed text in plain view (MK-UX-1, MK-UX-2)', () => {
  const hidden = renderToStaticMarkup(
    createElement(PasswordInput, { ...field, autoComplete: 'new-password' }),
  )
  expect(hidden).toContain('type="password"')
  expect(hidden).toMatch(/<button[^>]*aria-controls="pw"[^>]*>Show<\/button>/)
  // A screen reader hears what the button shows, not a bare "Show" (R3-PHONE-3).
  expect(hidden).toContain('aria-label="Show new password"')

  // What the Show button switches to: the typo is there to see.
  const shown = renderToStaticMarkup(
    createElement(PasswordField, {
      ...field,
      autoComplete: 'new-password',
      revealed: true,
      onToggleRevealed: () => {},
    }),
  )
  expect(shown).toContain('type="text"')
  expect(shown).toContain('value="correct-horsr-42"')
  expect(shown).toMatch(/<button[^>]*>Hide<\/button>/)
  expect(shown).toContain('aria-label="Hide new password"')
  expect(shown).toContain('autoCapitalize="none"')
  expect(shown).toContain('spellCheck="false"')
})

test('the sign-up password offers Show, and the log-in password does not (R3-PHONE-1)', () => {
  const signupField = {
    ...field,
    label: 'Password',
    name: 'password',
    hint: NEW_PASSWORD_HINT,
  }
  const signup = renderToStaticMarkup(
    createElement(PasswordInput, {
      ...signupField,
      autoComplete: accountFormPasswordAutoComplete('signup'),
    }),
  )
  expect(signup).toContain('autoComplete="new-password"')
  expect(signup).toContain('name="password"')
  expect(signup).toContain('aria-describedby="pw-hint"')
  expect(signup).toMatch(
    /<button[^>]*aria-label="Show password"[^>]*>Show<\/button>/,
  )

  const login = renderToStaticMarkup(
    createElement(PasswordInput, {
      ...signupField,
      hint: undefined,
      autoComplete: accountFormPasswordAutoComplete('login'),
    }),
  )
  expect(login).toContain('autoComplete="current-password"')
  expect(login).not.toContain('<button')
})

test('a current password stays hidden with no Show button, as before', () => {
  const current = renderToStaticMarkup(
    createElement(PasswordInput, {
      ...field,
      label: 'Current password',
      autoComplete: 'current-password',
    }),
  )
  expect(current).toContain('type="password"')
  expect(current).not.toContain('<button')

  // Without the toggle, `revealed` alone can never show the text.
  const noToggle = renderToStaticMarkup(
    createElement(PasswordField, {
      ...field,
      autoComplete: 'current-password',
      revealed: true,
    }),
  )
  expect(noToggle).toContain('type="password"')
})

test('the password change’s box says the new password will be the only way in, only while it is ticked (MK-UX-1)', () => {
  const box = (checked: boolean) =>
    renderToStaticMarkup(
      createElement(RemoveOtherWaysInBox, {
        label: 'Also remove every passkey and Google link',
        checked,
        onChange: () => {},
      }),
    )
  const unticked = box(false)
  expect(unticked).toContain('Also remove every passkey and Google link')
  expect(unticked).not.toContain('only way in')
  expect(unticked).not.toContain('aria-describedby')

  const ticked = box(true)
  expect(ticked).toContain(
    'Your new password will be your only way in. There’s no reset.',
  )
  expect(ticked).toContain(ONLY_WAY_IN_AFTER_BOX_TEXT)
  // The checkbox points at the line, so a screen reader reads it too.
  const noteId = /<p id="([^"]+)"/.exec(ticked)?.[1]
  expect(noteId).toBeDefined()
  expect(ticked).toContain(`aria-describedby="${noteId}"`)
})
