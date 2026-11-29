import type { Metadata } from 'next'

import { CommunityReportsClient } from './community-reports-client'

export const metadata: Metadata = {
  title: 'Reported word packs',
  robots: { index: false },
}

export default function CommunityReportsPage() {
  return <CommunityReportsClient />
}
