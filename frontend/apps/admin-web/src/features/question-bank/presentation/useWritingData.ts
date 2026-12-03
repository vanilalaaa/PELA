import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { useUseCases } from '@/app/useCases'
import type { WritingOptions } from '../application/writingTypes'
import { isWritingJobActive } from '../application/writingTypes'

export const writingKeys = {
  all: ['writing'] as const,
  job: (id: string) => ['writing', 'job', id] as const,
  jobs: ['writing', 'jobs'] as const,
  options: ['writing', 'options'] as const,
  item: (id: string) => ['writing', 'item', id] as const,
  list: (q: unknown) => ['writing', 'list', q] as const,
}

const DEFAULT_OPTIONS: WritingOptions = { topics: [], limits: { maxFileBytes: null } }

/** Topic và giới hạn tệp; chưa có endpoint (chế độ API) thì dùng mặc định phía client (topic chỉ xem, không kiểm dung lượng). */
export function useWritingOptions(): WritingOptions {
  const { writing } = useUseCases()
  const query = useQuery({ queryKey: writingKeys.options, queryFn: () => writing.catalog.getOptions(), staleTime: 5 * 60_000 })
  return query.data ?? DEFAULT_OPTIONS
}

/** Job nhập Writing: tự poll 2 giây khi còn chạy (đang xếp hàng hoặc đang xử lý); dừng khi xong. */
export function useWritingJob(jobId: string | null) {
  const { writing } = useUseCases()
  return useQuery({
    queryKey: writingKeys.job(jobId ?? ''),
    queryFn: () => writing.import.getImport(jobId!),
    enabled: !!jobId,
    refetchInterval: (q) => (q.state.data && isWritingJobActive(q.state.data) ? 2000 : false),
    retry: false,
    placeholderData: keepPreviousData,
  })
}

/** Làm mới mọi thứ của Writing (danh sách, chi tiết, job) sau khi dữ liệu đổi. */
export function useInvalidateWriting() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: writingKeys.all })
}
