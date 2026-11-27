import type { DrawingState } from '@drawing-games/drawing-model'

import { DrawingPainter, PAPER_ASPECT } from './painter'

const IMAGE_WIDTH = 1600
const CAPTION_HEIGHT = 104
const CAPTION_PADDING = 48

/**
 * Paints a drawing on white paper at a size worth keeping, with an optional
 * caption band under it, and returns it as a PNG.
 */
export function drawingToPng(
  drawing: DrawingState,
  caption: string | null,
): Promise<Blob> {
  const paperHeight = Math.round(IMAGE_WIDTH / PAPER_ASPECT)
  const paper = document.createElement('canvas')
  paper.width = IMAGE_WIDTH
  paper.height = paperHeight
  new DrawingPainter().paint(paper, drawing, null)

  const image = document.createElement('canvas')
  image.width = IMAGE_WIDTH
  image.height = paperHeight + (caption ? CAPTION_HEIGHT : 0)
  const context = image.getContext('2d')
  if (!context) return Promise.reject(new Error('Canvas is not available.'))
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, image.width, image.height)
  context.drawImage(paper, 0, 0)
  if (caption) {
    context.fillStyle = '#f5f0e8'
    context.fillRect(0, paperHeight, IMAGE_WIDTH, CAPTION_HEIGHT)
    context.fillStyle = '#181713'
    context.font = '600 40px system-ui, -apple-system, "Segoe UI", sans-serif'
    context.textBaseline = 'middle'
    context.fillText(
      caption,
      CAPTION_PADDING,
      paperHeight + CAPTION_HEIGHT / 2,
      IMAGE_WIDTH - CAPTION_PADDING * 2,
    )
  }
  return new Promise((resolve, reject) => {
    image.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('Could not make the image.'))
    }, 'image/png')
  })
}

/** A file name made of the word, safe on every system. */
export function drawingFileName(term: string): string {
  const slug = term
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return `dual-draw-${slug || 'drawing'}.png`
}

/** Phones and tablets keep images through the share sheet; computers download. */
export function savesThroughShareSheet(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  )
}

export type SaveImageOutcome = 'shared' | 'downloaded' | 'cancelled'

/**
 * Saves an image the way the device expects: the share sheet on a phone or
 * tablet (where "Save Image" lives), a download everywhere else. Call it
 * straight from a tap, with the image already made, so the share sheet is
 * allowed to open.
 */
export async function saveImage(
  blob: Blob,
  fileName: string,
  title: string,
): Promise<SaveImageOutcome> {
  const file = new File([blob], fileName, { type: blob.type })
  if (savesThroughShareSheet() && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return 'cancelled'
      }
    }
  }
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'downloaded'
}
