import type { WritingUseCases } from '@/app/useCases'
import type { WritingCatalogPort, WritingImportPort } from '@/features/question-bank/application/writingPorts'

const notStubbed = (name: string) => () => Promise.reject(new Error(`${name} not stubbed`))
const CAPABILITIES = { options: true, jobs: true, manualEntry: true }

/** Use case Writing cho test: mọi hàm mặc định từ chối; truyền `overrides` cho hàm cần dùng. */
export function stubWriting(overrides: { import?: Partial<WritingImportPort>; catalog?: Partial<WritingCatalogPort>; connected?: boolean } = {}): WritingUseCases {
  const base = (prefix: string) => new Proxy({} as Record<string, unknown>, { get: (_t, key) => (key === 'capabilities' ? CAPABILITIES : notStubbed(`${prefix}.${String(key)}`)) })
  return {
    import: { ...(base('import') as unknown as WritingImportPort), ...overrides.import },
    catalog: { ...(base('catalog') as unknown as WritingCatalogPort), capabilities: CAPABILITIES, ...overrides.catalog },
    connected: overrides.connected ?? true,
  }
}
