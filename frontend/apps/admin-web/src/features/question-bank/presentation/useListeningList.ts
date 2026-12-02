import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useUseCases } from '@/app/useCases'
import type { TableState } from '@/core/hooks/useTableUrlState'
import { isOrderableFilter } from '../application/reorderMode'
import type { ListeningListQuery } from '../application/types'
import { listeningKeys } from './useListeningData'

export const LIST_SCHEMA_SORTABLE = ['title', 'topic', 'cefrLevel', 'questionCount', 'durationSec', 'createdAt'] as const

/** Truy vấn danh sách từ trạng thái URL. Khi lọc đủ để sắp xếp thứ tự thì tải cả nhóm (orderIndex, tối đa 50 + 1 để biết có vượt không). */
export function toListQuery(state: TableState): ListeningListQuery {
  const filter = { topic: state.selects.topic ?? null, cefrLevel: state.selects.cefrLevel ?? null, status: (state.selects.status as 'published' | 'retired' | null) ?? null, q: state.q }
  if (isOrderableFilter(filter)) return { ...filter, sort: { field: 'orderIndex', dir: 'asc' }, page: 1, pageSize: 51 }
  return { ...filter, sort: state.sort, page: state.page, pageSize: state.pageSize }
}

/** Danh sách bài nghe: giữ dữ liệu cũ chỉ khi đang tải; lỗi của truy vấn hiện tại thì báo lỗi, không hiện dữ liệu trang trước. */
export function useListeningList(state: TableState, enabled: boolean) {
  const { listening } = useUseCases()
  const query = useMemo(() => toListQuery(state), [state])
  const result = useQuery({
    queryKey: listeningKeys.list(query),
    queryFn: () => listening.catalog.listClips(query),
    placeholderData: keepPreviousData,
    enabled,
    retry: false,
  })
  return { query, result }
}
