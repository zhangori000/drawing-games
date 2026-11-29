import type { Metadata } from 'next'

import { CommunityPackClient } from './community-pack-client'

export const metadata: Metadata = {
  title: 'Community word pack',
}

interface CommunityPackPageProps {
  readonly params: Promise<{ packId: string }>
}

export default async function CommunityPackPage({
  params,
}: CommunityPackPageProps) {
  const { packId } = await params
  return <CommunityPackClient packId={packId} />
}
