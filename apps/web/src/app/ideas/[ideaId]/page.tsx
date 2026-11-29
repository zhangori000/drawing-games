import type { Metadata } from 'next'

import { IdeaDetailClient } from './idea-detail-client'

export const metadata: Metadata = {
  title: 'Idea · Idea board',
}

interface IdeaPageProps {
  readonly params: Promise<{ ideaId: string }>
}

export default async function IdeaPage({ params }: IdeaPageProps) {
  const { ideaId } = await params
  return <IdeaDetailClient key={ideaId} ideaId={ideaId} />
}
