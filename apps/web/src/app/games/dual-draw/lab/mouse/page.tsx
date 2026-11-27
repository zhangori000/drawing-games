import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { MouseLab } from './mouse-lab'

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: 'Mouse pick lab',
  description: 'Replays the mouse that picks the next round mode.',
}

/** A test page: served by the local dev server only, never in production. */
export default function MouseLabPage() {
  if (process.env.NODE_ENV === 'production') notFound()
  return <MouseLab />
}
