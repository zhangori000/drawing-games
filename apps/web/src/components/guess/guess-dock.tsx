'use client'

import { GUESS_MAX_LENGTH } from '@drawing-games/game-core'
import {
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react'

import { isEditableElement, isModalOpen } from '../layout/editable'
import { useInAppKeyboard } from '../layout/game-viewport'
import { cx } from '../ui/cx'
import { KeyboardIcon, SendIcon } from '../ui/icons'
import { usePressKeepingFocus } from '../ui/use-press-keeping-focus'
import { CompactKeyboard } from './compact-keyboard'
import {
  describeFeedback,
  type FeedbackTone,
  type GuessDockFeedback,
} from './guess-feedback'
import {
  useCoarsePointer,
  useCompactKeyboardPreference,
} from './keyboard-preference'

export type { GuessDockFeedback }

export interface GuessDockProps {
  readonly onGuess: (text: string) => Promise<void>
  readonly disabledReason?: string | null
  readonly feedback?: GuessDockFeedback | null
  readonly placeholder?: string
  readonly typeAnywhere?: boolean
  readonly idleStatus?: ReactNode
  readonly statusAside?: ReactNode
  readonly className?: string
}

const TONE_CLASSES: Readonly<Record<FeedbackTone, string>> = {
  correct: 'bg-[#1f9d72] text-white',
  warm: 'bg-[#fbf3cf] text-[#181713]',
  neutral: 'text-black/60',
  error: 'bg-[#ff6b4a] text-[#181713]',
}

export function GuessDock({
  onGuess,
  disabledReason = null,
  feedback = null,
  placeholder = 'Type your guess',
  typeAnywhere = true,
  idleStatus,
  statusAside,
  className,
}: GuessDockProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const pendingCaretPositionRef = useRef<number | null>(null)
  const selectRestoredGuessOnNextCommitRef = useRef(false)
  const [value, setValue] = useState('')
  const [lastGuess, setLastGuess] = useState<string | null>(null)
  const [sendError, setSendError] = useState<{
    message: string
    afterFeedbackId: number | null
  } | null>(null)
  const [compact, setCompact] = useCompactKeyboardPreference()
  const [compactHidden, setCompactHidden] = useState(false)
  const coarsePointer = useCoarsePointer()
  const feedbackId = useId()
  const disabled = disabledReason !== null
  const showCompact = compact && !disabled && !compactHidden
  useInAppKeyboard(showCompact)

  const focusInput = () => inputRef.current?.focus({ preventScroll: true })

  const latestFeedbackIdRef = useRef<number | null>(feedback?.id ?? null)
  useLayoutEffect(() => {
    latestFeedbackIdRef.current = feedback?.id ?? null
  }, [feedback])

  useLayoutEffect(() => {
    const caret = pendingCaretPositionRef.current
    const selectAll = selectRestoredGuessOnNextCommitRef.current
    const input = inputRef.current
    pendingCaretPositionRef.current = null
    selectRestoredGuessOnNextCommitRef.current = false
    if (!input || document.activeElement !== input) return
    if (selectAll) input.setSelectionRange(0, input.value.length)
    else if (caret !== null) input.setSelectionRange(caret, caret)
  }, [value])

  const submit = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault()
    focusInput()
    const text = value.trim()
    if (!text || disabled) return

    setValue('')
    setLastGuess(text)
    setSendError(null)
    try {
      await onGuess(text)
    } catch (error) {
      const reason =
        error instanceof Error && error.message
          ? error.message
          : 'That guess did not send. Try again.'
      const restored = (inputRef.current?.value ?? '') === ''
      if (restored) {
        selectRestoredGuessOnNextCommitRef.current = true
        setValue(text)
      }
      setSendError({
        message: restored ? reason : `“${text}” didn’t send. ${reason}`,
        afterFeedbackId: latestFeedbackIdRef.current,
      })
    } finally {
      focusInput()
    }
  }

  const replaceSelection = (text: string) => {
    const input = inputRef.current
    const focused = input !== null && document.activeElement === input
    const start = focused
      ? (input.selectionStart ?? value.length)
      : value.length
    const end = focused ? (input.selectionEnd ?? value.length) : value.length
    const next = (value.slice(0, start) + text + value.slice(end)).slice(
      0,
      GUESS_MAX_LENGTH,
    )
    pendingCaretPositionRef.current = Math.min(start + text.length, next.length)
    setValue(next)
    if (!focused) focusInput()
  }

  const backspace = () => {
    const input = inputRef.current
    const focused = input !== null && document.activeElement === input
    const start = focused
      ? (input.selectionStart ?? value.length)
      : value.length
    const end = focused ? (input.selectionEnd ?? value.length) : value.length
    if (start === end && start === 0) return
    const from = start === end ? start - 1 : start
    pendingCaretPositionRef.current = from
    setValue(value.slice(0, from) + value.slice(end))
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowUp' && lastGuess) {
      event.preventDefault()
      pendingCaretPositionRef.current = lastGuess.length
      setValue(lastGuess)
    }
  }

  const onWindowKey = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (!typeAnywhere || disabled || event.defaultPrevented) return
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing)
      return
    if (event.key.length !== 1) return
    const input = inputRef.current
    const active = document.activeElement
    if (
      !input ||
      active === input ||
      isEditableElement(active) ||
      isModalOpen()
    )
      return
    if (event.key === ' ' && active && active !== document.body) return
    event.preventDefault()
    focusInput()
    pendingCaretPositionRef.current = Math.min(
      value.length + 1,
      GUESS_MAX_LENGTH,
    )
    setValue((current) => (current + event.key).slice(0, GUESS_MAX_LENGTH))
  })

  useEffect(() => {
    const listener = (event: globalThis.KeyboardEvent) => onWindowKey(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  const switchKeyboard = (useCompact: boolean) => {
    const input = inputRef.current
    setCompact(useCompact)
    setCompactHidden(false)
    if (!input) return
    input.inputMode = useCompact ? 'none' : 'text'
    input.blur()
    input.focus({ preventScroll: true })
  }

  const status =
    sendError && sendError.afterFeedbackId === (feedback?.id ?? null)
      ? { message: sendError.message, tone: 'error' as const }
      : feedback
        ? describeFeedback(feedback)
        : null

  const keyboardSwitchPress = usePressKeepingFocus(() =>
    switchKeyboard(!compact),
  )
  const sendPress = usePressKeepingFocus(() => void submit())
  const showKeyboardSwitch = !disabled && coarsePointer
  return (
    <div className={cx('shrink-0 bg-[#f5f0e8]', className)}>
      <form
        onSubmit={submit}
        aria-label="Guess the drawing"
        className={cx(
          'grid gap-x-2 gap-y-0.5 px-3 pb-0.5 pt-1.5 @container',
          showKeyboardSwitch
            ? 'grid-cols-[minmax(0,1fr)_auto_auto]'
            : 'grid-cols-[minmax(0,1fr)_auto]',
        )}
      >
        <label className="sr-only" htmlFor={`${feedbackId}-input`}>
          Your guess
        </label>
        <input
          ref={inputRef}
          id={`${feedbackId}-input`}
          name="guess"
          value={value}
          onChange={(event) =>
            setValue(event.target.value.slice(0, GUESS_MAX_LENGTH))
          }
          onKeyDown={handleKeyDown}
          onClick={() => setCompactHidden(false)}
          disabled={disabled}
          placeholder={disabled ? (disabledReason ?? '') : placeholder}
          aria-describedby={feedbackId}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="send"
          inputMode={compact && !disabled ? 'none' : 'text'}
          maxLength={GUESS_MAX_LENGTH}
          className="min-h-11 min-w-0 rounded-xl border border-black/10 bg-white px-4 text-base text-[#181713] outline-none placeholder:text-black/40 focus:ring-4 focus:ring-[#5c4cf2]/25 disabled:bg-white/60"
        />
        {showKeyboardSwitch ? (
          <button
            type="button"
            {...keyboardSwitchPress}
            aria-label={compact ? 'Use phone keyboard' : 'Use compact keyboard'}
            title={compact ? 'Use phone keyboard' : 'Use compact keyboard'}
            data-testid="keyboard-switch"
            className="grid min-h-11 min-w-11 place-items-center rounded-xl border border-black/10 bg-white text-black/65 transition active:scale-95"
          >
            <KeyboardIcon width={20} height={20} />
          </button>
        ) : null}
        <button
          type="submit"
          disabled={disabled || value.trim().length === 0}
          {...sendPress}
          aria-label="Send guess"
          className="inline-flex min-h-11 min-w-12 items-center justify-center gap-1.5 rounded-xl border border-black/10 bg-[#5c4cf2] px-4 font-bold text-white transition active:translate-x-px active:translate-y-px disabled:opacity-45"
        >
          <SendIcon width={18} height={18} />
          <span className="hidden @min-[28rem]:inline">Guess</span>
        </button>
        <div
          className={cx(
            'flex min-h-6 min-w-0 items-center gap-2',
            showKeyboardSwitch ? 'col-span-3' : 'col-span-2',
          )}
        >
          <p
            id={feedbackId}
            role="status"
            aria-live="polite"
            className="flex min-w-0 flex-1 items-center"
          >
            {status ? (
              <span
                key={feedback?.id ?? 'error'}
                className={cx(
                  '[overflow-wrap:anywhere] rounded-lg px-2.5 py-0.5 text-sm font-bold leading-5',
                  TONE_CLASSES[status.tone],
                )}
              >
                {status.message}
              </span>
            ) : disabled ? (
              <span className="[overflow-wrap:anywhere] px-1 text-xs text-black/45">
                {disabledReason}
              </span>
            ) : (
              (idleStatus ?? null)
            )}
          </p>
          {statusAside}
        </div>
      </form>
      {showCompact ? (
        <CompactKeyboard
          onKey={replaceSelection}
          onBackspace={backspace}
          onSend={() => void submit()}
          onHide={() => setCompactHidden(true)}
          sendDisabled={value.trim().length === 0}
        />
      ) : null}
    </div>
  )
}
