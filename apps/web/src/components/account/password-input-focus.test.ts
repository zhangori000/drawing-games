import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'

import { PasswordField } from './password-input'

interface RecordedButtonProps {
  readonly children?: ReactNode
  readonly onClick?: (event: { preventDefault: () => void }) => void
  readonly onPointerDown?: (event: { preventDefault: () => void }) => void
}

const recorded = vi.hoisted(() => [] as RecordedButtonProps[])

// The Show button's own props, which static markup leaves out.
vi.mock('@/components/ui/button', () => ({
  Button: (props: RecordedButtonProps) => {
    recorded.push(props)
    return createElement('button', { type: 'button' }, props.children)
  },
}))

test('Show and Hide keep focus in the password field, so a phone keeps its keyboard open (R3-PHONE-2)', () => {
  const toggle = vi.fn()
  renderToStaticMarkup(
    createElement(PasswordField, {
      id: 'pw',
      label: 'New password',
      value: 'half a passw',
      onChange: () => {},
      autoComplete: 'new-password',
      onToggleRevealed: toggle,
    }),
  )
  const button = recorded.at(-1)
  if (button?.onPointerDown === undefined || button.onClick === undefined) {
    throw new Error('the Show button should handle the press itself')
  }

  // Cancelling the pointer-down stops the tap from moving focus to the button.
  const pointerDown = { preventDefault: vi.fn() }
  button.onPointerDown(pointerDown)
  expect(pointerDown.preventDefault).toHaveBeenCalledTimes(1)

  // A click, as Enter or Space on the button sends, still shows the password.
  button.onClick({ preventDefault: () => {} })
  expect(toggle).toHaveBeenCalledTimes(1)
})
