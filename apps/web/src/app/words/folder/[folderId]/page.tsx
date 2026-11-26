import type { Metadata } from 'next'

import { FolderClient } from './folder-client'

export const metadata: Metadata = {
  title: 'Folder · My words',
}

interface FolderPageProps {
  readonly params: Promise<{ folderId: string }>
}

export default async function FolderPage({ params }: FolderPageProps) {
  const { folderId } = await params
  return <FolderClient folderId={folderId} />
}
