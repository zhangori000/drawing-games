import type { Metadata } from 'next'

import { SharePackClient } from './share-pack-client'

export const metadata: Metadata = {
  title: 'Share a word pack · My words',
}

interface SharePackPageProps {
  readonly params: Promise<{ packId: string }>
}

export default async function SharePackPage({ params }: SharePackPageProps) {
  const { packId } = await params
  return <SharePackClient packId={packId} />
}
