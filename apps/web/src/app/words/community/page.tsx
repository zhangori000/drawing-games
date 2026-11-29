import type { Metadata } from 'next'

import { CommunityClient } from './community-client'

export const metadata: Metadata = {
  title: 'Community word packs',
  description:
    'Word packs other players shared. Play one as it is, or save a copy and change it.',
}

export default function CommunityPage() {
  return <CommunityClient />
}
