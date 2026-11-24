const NON_TEXT_INPUT_TYPES = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
])

export function isEditableElement(
  element: Element | EventTarget | null,
): boolean {
  if (!(element instanceof HTMLElement)) return false
  if (element.isContentEditable) return true
  if (element instanceof HTMLTextAreaElement) return !element.disabled
  if (element instanceof HTMLSelectElement) return true
  if (element instanceof HTMLInputElement) {
    return !element.disabled && !NON_TEXT_INPUT_TYPES.has(element.type)
  }
  return false
}

const ENTER_ACTIVATED_CONTROLS =
  'button, a[href], summary, input, select, textarea, [role="button"], [role="link"]'

export function activatesOnEnter(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest(ENTER_ACTIVATED_CONTROLS) !== null
  )
}

export function isModalOpen(): boolean {
  return document.querySelector('dialog[open]') !== null
}
