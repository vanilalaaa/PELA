import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useUseCases } from '@/app/useCases'
import type { TableState } from '@/core/hooks/useTableUrlState'
import { CEFR_LEVELS, LEARNER_STATUSES, type CefrLevel, type LearnerListQuery, type LearnerStatus } from '../application/types'

export const learnersKeys = {
  all: ['learners'] as const,
  list: (q: unknown) => ['learners', 'list', q] as const,
  detail: (id: string) => ['learners', 'detail', id] as const,
}

/** Truy vấn danh sách từ trạng thái URL (bộ lọc đã được `parseTableState` kiểm giá trị). */
export function toLearnerQuery(state: TableState): LearnerListQuery {
  return {
    q: state.q,
    status: (state.selects.status as LearnerStatus | null) ?? null,
    cefrLevel: (state.selects.cefrLevel as CefrLevel | null) ?? null,
    from: state.from,
    to: state.to,
    sort: state.sort,
    page: state.page,
    pageSize: state.pageSize,
  }
}

export const LEARNER_FILTERS = { status: LEARNER_STATUSES, cefrLevel: CEFR_LEVELS } as const

/** Danh sách tài khoản: giữ dữ liệu cũ chỉ khi đang tải; lỗi của truy vấn hiện tại thì báo lỗi, không hiện dữ liệu trang trước. */
export function useLearnersList(state: TableState) {
  const { learners } = useUseCases()
  const query = useMemo(() => toLearnerQuery(state), [state])
  const result = useQuery({ queryKey: learnersKeys.list(query), queryFn: () => learners.list(query), placeholderData: keepPreviousData, retry: false })
  return { query, result }
}

/** Làm mới mọi thứ của Tài khoản người học (danh sách, chi tiết) sau khi dữ liệu đổi. */
export function useInvalidateLearners() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: learnersKeys.all })
}

/** Chi tiết một tài khoản. 404 (không tồn tại hoặc là Admin) không thử lại. */
export function useLearnerDetail(userId: string) {
  const { learners } = useUseCases()
  return useQuery({ queryKey: learnersKeys.detail(userId), queryFn: () => learners.get(userId), retry: false })
}
