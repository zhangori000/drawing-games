'use client'

import { useEffect, useState } from 'react'

import { donationUrl } from '@/lib/donation'
import { freePlanNote, type FreePlanNoteCopy } from '@/lib/free-plan-note'
import { getUsageToday } from '@/lib/realtime/usage-api'

const formatResetTime = (ms: number) =>
  new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(ms)

export function FreePlanNote() {
  const [note, setNote] = useState<FreePlanNoteCopy>(() =>
    freePlanNote(null, formatResetTime),
  )

  useEffect(() => {
    const controller = new AbortController()
    void getUsageToday(controller.signal).then((usage) => {
      if (usage && !controller.signal.aborted) {
        setNote(freePlanNote(usage, formatResetTime))
      }
    })
    return () => controller.abort()
  }, [])

  const href = donationUrl()
  return (
    <p className="mt-6 min-h-18 text-sm leading-6 text-black/55 sm:min-h-12">
      {note.before}
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-4 hover:text-[#181713]"
        >
          {note.linkText}
        </a>
      ) : (
        note.linkText
      )}
      {note.after}
    </p>
  )
}
