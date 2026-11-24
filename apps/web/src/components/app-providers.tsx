'use client'

import type { ReactNode } from 'react'

import { AccountProvider } from '@/lib/account/account-provider'

export function AppProviders({ children }: { children: ReactNode }) {
  return <AccountProvider>{children}</AccountProvider>
}
