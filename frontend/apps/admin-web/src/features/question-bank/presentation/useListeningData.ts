import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { LISTENING_LIMITS } from '@pela/domain'
import { useUseCases } from '@/app/useCases'
import { isJobActive, type ListeningOptions } from '../application/types'

export const listeningKeys = {
  all: ['listening'] as const,
  job: (id: string) => ['listening', 'job', id] as const,
  jobs: ['listening', 'jobs'] as const,
  options: ['listening', 'options'] as const,
  clip: (id: string) => ['listening', 'clip', id] as const,
  list: (q: unknown) => ['listening', 'list', q] as const,
}

const DEFAULT_OPTIONS: ListeningOptions = { voices: [], topics: [], limits: { ...LISTENING_LIMITS } }

/** Danh sách giọng, topic và giới hạn; chưa có endpoint (chế độ API) thì dùng mặc định phía client. */
export function useListeningOptions(): ListeningOptions {
  const { listening } = useUseCases()
  const query = useQuery({ queryKey: listeningKeys.options, queryFn: () => listening.catalog.getOptions(), staleTime: 5 * 60_000 })
  return query.data ?? DEFAULT_OPTIONS
}

/** Job nhập: tự poll 2 giây khi còn chạy (đang xếp hàng hoặc đang xử lý; tạo audio là request đồng bộ nên không tính, API-39); dừng khi xong. */
export function useImportJob(jobId: string | null) {
  const { listening } = useUseCases()
  return useQuery({
    queryKey: listeningKeys.job(jobId ?? ''),
    queryFn: () => listening.import.getImport(jobId!),
    enabled: !!jobId,
    refetchInterval: (q) => (q.state.data && isJobActive(q.state.data) ? 2000 : false),
    retry: false,
    placeholderData: keepPreviousData,
  })
}

/** Làm mới mọi thứ của Listening (danh sách, chi tiết, job) sau khi dữ liệu đổi. */
export function useInvalidateListening() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: listeningKeys.all })
}
