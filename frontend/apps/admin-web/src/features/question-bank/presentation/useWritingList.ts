import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useUseCases } from '@/app/useCases'
import type { TableState } from '@/core/hooks/useTableUrlState'
import type { WritingItemStatus, WritingListQuery } from '../application/writingTypes'
import { writingKeys } from './useWritingData'

export const WRITING_SORTABLE = ['text', 'questionType', 'topic', 'cefrLevel', 'minWords', 'createdAt'] as const

/** Truy vấn danh sách từ trạng thái URL: lọc, tìm, sắp xếp và phân trang đều ở server. */
export function toWritingQuery(state: TableState): WritingListQuery {
  return {
    q: state.q,
    topic: state.selects.topic ?? null,
    cefrLevel: state.selects.cefrLevel ?? null,
    questionType: state.selects.questionType ?? null,
    status: (state.selects.status as WritingItemStatus | undefined) ?? null,
    sort: state.sort,
    page: state.page,
    pageSize: state.pageSize,
  }
}

/** Danh sách đề Writing: giữ dữ liệu cũ chỉ khi đang tải; lỗi của truy vấn hiện tại thì báo lỗi, không hiện dữ liệu trang trước. */
export function useWritingList(state: TableState, enabled: boolean) {
  const { writing } = useUseCases()
  const query = useMemo(() => toWritingQuery(state), [state])
  const result = useQuery({
    queryKey: writingKeys.list(query),
    queryFn: () => writing.catalog.listItems(query),
    placeholderData: keepPreviousData,
    enabled,
    retry: false,
  })
  return { query, result }
}
