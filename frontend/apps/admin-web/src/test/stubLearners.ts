import type { LearnersUseCases } from '@/features/learners/application/learnersUseCases'

const notStubbed = (name: string) => () => Promise.reject(new Error(`learners.${name} not stubbed`))

/** Use case Tài khoản người học cho test: mọi hàm mặc định từ chối; truyền `overrides` cho hàm cần dùng. */
export function stubLearners(overrides: Partial<LearnersUseCases> = {}): LearnersUseCases {
  return {
    list: notStubbed('list'),
    get: notStubbed('get'),
    suspend: notStubbed('suspend'),
    unsuspend: notStubbed('unsuspend'),
    remove: notStubbed('remove'),
    ...overrides,
  }
}
