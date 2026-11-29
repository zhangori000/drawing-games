import type { Metadata } from 'next'

import { IdeasAdminClient } from './ideas-admin-client'

export const metadata: Metadata = {
  title: 'Idea board · Developer',
  robots: { index: false, follow: false },
}

export default function IdeasAdminPage() {
  return <IdeasAdminClient />
}
