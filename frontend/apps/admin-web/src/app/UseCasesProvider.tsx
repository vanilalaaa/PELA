import type { ReactNode } from 'react'
import { UseCasesContext, type UseCases } from './useCases'

export function UseCasesProvider({ value, children }: { value: UseCases; children: ReactNode }) {
  return <UseCasesContext.Provider value={value}>{children}</UseCasesContext.Provider>
}
