import type { ListeningUseCases } from '@/app/useCases'
import type { ListeningCatalogPort, ListeningImportPort } from '@/features/question-bank/application/ports'

const notStubbed = (name: string) => () => Promise.reject(new Error(`${name} not stubbed`))

/** Use case Listening cho test: mọi hàm mặc định từ chối; truyền `overrides` cho hàm cần dùng. */
export function stubListening(overrides: { import?: Partial<ListeningImportPort>; catalog?: Partial<ListeningCatalogPort>; catalogConnected?: boolean } = {}): ListeningUseCases {
  const base = (prefix: string) =>
    new Proxy({} as Record<string, unknown>, { get: (_t, key) => (key === 'capabilities' ? { options: true, jobs: true, reorder: true } : notStubbed(`${prefix}.${String(key)}`)) })
  return {
    import: { ...(base('import') as unknown as ListeningImportPort), ...overrides.import },
    catalog: { ...(base('catalog') as unknown as ListeningCatalogPort), capabilities: { options: true, jobs: true, reorder: true }, ...overrides.catalog },
    catalogConnected: overrides.catalogConnected ?? true,
  }
}

