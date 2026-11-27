'use client'

import { useEffect, useRef } from 'react'

import { cx } from '@/components/ui/cx'

import type { DrawingTool } from './palette'
import { saveColor, useSavedColors } from './saved-colors'

const WHEEL =
  'conic-gradient(from 0deg, #ff4d4d, #ffb84d, #f5e94d, #5fd35f, #4dd3d3, #4d79ff, #b84dff, #ff4db8, #ff4d4d)'

export function CustomColors({
  color,
  tool,
  onColorChange,
  size,
}: {
  readonly color: string
  readonly tool: DrawingTool
  readonly onColorChange: (color: string) => void
  readonly size: 'strip' | 'slider'
}) {
  const saved = useSavedColors()
  const inputRef = useRef<HTMLInputElement>(null)
  const hitbox = size === 'strip' ? 'size-11' : 'size-10'
  const dot = size === 'strip' ? 'size-7' : 'size-7'

  useEffect(() => {
    const input = inputRef.current
    if (!input) return
    const commit = () => saveColor(input.value)
    input.addEventListener('change', commit)
    return () => input.removeEventListener('change', commit)
  }, [])

  return (
    <>
      {saved.map((value) => {
        const selected = value === color && tool === 'pen'
        return (
          <button
            key={value}
            type="button"
            aria-pressed={value === color}
            aria-label={`Saved color ${value}`}
            title="Saved color"
            onClick={() => onColorChange(value)}
            className={cx(
              'grid shrink-0 snap-start place-items-center rounded-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35',
              hitbox,
            )}
          >
            <span
              className={cx(
                'block rounded-full border border-ink/10',
                dot,
                selected &&
                  'ring-1 ring-ink/10 ring-offset-2 ring-offset-surface',
              )}
              style={{ backgroundColor: value }}
            />
          </button>
        )
      })}
      <label
        title="More colors"
        className={cx(
          'relative grid shrink-0 snap-start place-items-center rounded-full has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-accent/35',
          hitbox,
        )}
      >
        <input
          ref={inputRef}
          type="color"
          aria-label="More colors"
          defaultValue={color.startsWith('#') ? color : '#181713'}
          onChange={(event) => onColorChange(event.target.value)}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
        <span
          aria-hidden="true"
          className={cx('block rounded-full border border-ink/10', dot)}
          style={{ background: WHEEL }}
        />
      </label>
    </>
  )
}
