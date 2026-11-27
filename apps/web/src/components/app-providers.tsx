'use client'

import type { ReactNode } from 'react'

import { useThemeSync } from '@/components/theme/theme'
import { AccountProvider } from '@/lib/account/account-provider'

export function AppProviders({ children }: { children: ReactNode }) {
  useThemeSync()
  return <AccountProvider>{children}</AccountProvider>
}
