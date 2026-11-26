import type { Metadata } from 'next'

import { PackEditor } from './pack-editor'

export const metadata: Metadata = {
  title: 'Word pack · My words',
}

interface PackPageProps {
  readonly params: Promise<{ packId: string }>
  readonly searchParams: Promise<{ paste?: string | string[] }>
}

export default async function PackPage({
  params,
  searchParams,
}: PackPageProps) {
  const [{ packId }, query] = await Promise.all([params, searchParams])
  return <PackEditor packId={packId} openPaste={query.paste === '1'} />
}
