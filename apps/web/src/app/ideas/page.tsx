import type { Metadata } from 'next'

import { IdeaBoardClient } from './idea-board-client'

export const metadata: Metadata = {
  title: 'Idea board',
  description: 'Ideas from players for Dual Draw. Like the ones you want too.',
}

export default function IdeaBoardPage() {
  return <IdeaBoardClient />
}
