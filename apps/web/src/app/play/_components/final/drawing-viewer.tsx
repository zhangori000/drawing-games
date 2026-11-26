'use client'

import { useEffect, useState } from 'react'

import {
  drawingFileName,
  drawingToPng,
  saveImage,
  savesThroughShareSheet,
} from '@/components/drawing/drawing-image'
import { Button } from '@/components/ui/button'
import { cx } from '@/components/ui/cx'
import { Modal } from '@/components/ui/modal'
import { useCanvasDrawing } from '@/lib/realtime/use-canvas'

import { useRoomSession } from '../room-session'
import { CanvasThumb, ReadOnlyCanvas } from '../shared/room-canvas'

export interface DrawingInfo {
  readonly canvasId: string
  readonly label: string
  readonly term: string
  readonly drawerName: string
}

/** A round's drawing that opens larger, with a way to save it. */
export function EnlargeableDrawing({
  drawing,
  className,
}: {
  readonly drawing: DrawingInfo
  readonly className?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Enlarge ${drawing.label}`}
        className={cx(
          'relative block w-full rounded-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#5c4cf2]/35 [&_canvas]:pointer-events-none',
          className,
        )}
      >
        <CanvasThumb canvasId={drawing.canvasId} label={drawing.label} />
        <span
          aria-hidden="true"
          className="absolute bottom-1.5 right-1.5 grid size-8 place-items-center rounded-full bg-white text-[#181713] shadow-[0_1px_4px_rgba(24,23,19,0.18)] ring-1 ring-black/10"
        >
          <MagnifierIcon className="size-4" />
        </span>
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={drawing.term}
        description={`${drawing.drawerName} drew this`}
        className="w-[min(100%-1rem,56rem)]"
      >
        <DrawingViewerBody drawing={drawing} onClose={() => setOpen(false)} />
      </Modal>
    </>
  )
}

function DrawingViewerBody({
  drawing,
  onClose,
}: {
  readonly drawing: DrawingInfo
  readonly onClose: () => void
}) {
  const { canvasStore } = useRoomSession()
  const state = useCanvasDrawing(canvasStore, drawing.canvasId)
  const [image, setImage] = useState<Blob | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [shareSheet] = useState(savesThroughShareSheet)

  useEffect(() => {
    let current = true
    drawingToPng(state, `${drawing.term} · drawn by ${drawing.drawerName}`)
      .then((blob) => {
        if (current) setImage(blob)
      })
      .catch(() => {
        if (current) setNote('This drawing could not be turned into an image.')
      })
    return () => {
      current = false
    }
  }, [state, drawing.term, drawing.drawerName])

  const save = async () => {
    if (image === null) return
    const outcome = await saveImage(
      image,
      drawingFileName(drawing.term),
      drawing.term,
    )
    setNote(outcome === 'downloaded' ? 'Saved to your downloads.' : null)
  }

  return (
    <div className="grid gap-3">
      <ReadOnlyCanvas
        canvasId={drawing.canvasId}
        label={drawing.label}
        className="aspect-[4/3] w-full"
      />
      <div className="flex flex-wrap items-center justify-end gap-2">
        <p aria-live="polite" className="mr-auto text-sm text-black/60">
          {note}
        </p>
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
        <Button onClick={() => void save()} disabled={image === null}>
          <DownloadIcon className="size-[18px]" />
          {shareSheet ? 'Save image' : 'Download'}
        </Button>
      </div>
    </div>
  )
}

function MagnifierIcon({ className }: { readonly className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      className={className}
    >
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5 21 21M10.5 8v5M8 10.5h5" />
    </svg>
  )
}

function DownloadIcon({ className }: { readonly className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19h14" />
    </svg>
  )
}
