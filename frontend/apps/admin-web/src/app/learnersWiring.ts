import type { PelaClient } from '@pela/api-contract'
import { createLearnersUseCases, type LearnersUseCases } from '@/features/learners/application/learnersUseCases'
import { createApiLearnersRepository } from '@/features/learners/infrastructure/ApiLearnersRepository'
import type { MockLearners } from '@/features/learners/infrastructure/mock/createMockLearners'

export interface LearnersWiring {
  /** Client API thật; null khi chạy mock hoàn toàn. */
  client: PelaClient | null
  /** Chỉ có khi build chạy mock (hằng số lúc build, nên bản build thật không chứa mã mock). */
  loadMock?: () => Promise<MockLearners>
}

/**
 * Nối nguồn dữ liệu Tài khoản người học. Không trộn mock với API thật: có client thì mọi thao tác qua `/admin/users`
 * (Bảng 6.13, API-41…44), không có thì mọi thao tác qua server giả.
 */
export async function wireLearners({ client, loadMock }: LearnersWiring): Promise<LearnersUseCases> {
  if (client) return createLearnersUseCases(createApiLearnersRepository(client))
  if (!loadMock) throw new Error('Learners mock is not available in this build')
  return createLearnersUseCases((await loadMock()).learners)
}
