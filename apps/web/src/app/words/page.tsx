import type { Metadata } from 'next'

import { MyWordsClient } from './my-words-client'

export const metadata: Metadata = {
  title: 'My words',
  description: 'Your own word packs for Dual Draw, sorted into folders.',
}

export default function MyWordsPage() {
  return <MyWordsClient />
}
