import type { Metadata } from 'next'

import { LoadClient } from './load-client'

export const metadata: Metadata = {
  title: 'Server load',
  robots: { index: false },
}

export default function LoadPage() {
  return <LoadClient />
}
