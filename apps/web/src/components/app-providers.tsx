'use client'

import type { ReactNode } from 'react'

import { useThemeSync } from '@/components/theme/theme'
import { AccountProvider } from '@/lib/account/account-provider'
import { useRouteTrail } from '@/lib/navigation/previous-path'

export function AppProviders({ children }: { children: ReactNode }) {
  useThemeSync()
  useRouteTrail()
  return <AccountProvider>{children}</AccountProvider>
}
