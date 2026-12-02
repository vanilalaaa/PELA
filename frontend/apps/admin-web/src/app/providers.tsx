import { QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Toaster } from '@/core/ui/sonner'
import { queryClient } from './container'
import { SessionBridge } from './session/SessionBridge'

/** Provider toàn app (TanStack Query). kèm Toaster (core/ui/sonner). */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <SessionBridge />
      {children}
      <Toaster />
    </QueryClientProvider>
  )
}
