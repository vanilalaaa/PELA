import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useUseCases } from '@/app/useCases'
import { sanitizeSort } from '@/core/application/sortContract'
import type { TableState } from '@/core/hooks/useTableUrlState'
import { writingSortFields } from '../application/listSort'
import type { WritingItemStatus, WritingListQuery } from '../application/writingTypes'
import { writingKeys } from './useWritingData'

/**
 * Truy vấn danh sách từ trạng thái URL: lọc, tìm, sắp xếp và phân trang đều ở server. Sắp xếp ngoài `sortFields` (link cũ, chế độ API
 * chưa có `sort`) bị bỏ, không gửi lên server.
 */
export function toWritingQuery(state: TableState, sortFields: readonly string[]): WritingListQuery {
  return {
    q: state.q,
    topic: state.selects.topic ?? null,
    cefrLevel: state.selects.cefrLevel ?? null,
    questionType: state.selects.questionType ?? null,
    status: (state.selects.status as WritingItemStatus | undefined) ?? null,
    sort: sanitizeSort(state.sort, sortFields),
    page: state.page,
    pageSize: state.pageSize,
  }
}

/** Danh sách đề Writing: giữ dữ liệu cũ chỉ khi đang tải; lỗi của truy vấn hiện tại thì báo lỗi, không hiện dữ liệu trang trước. */
export function useWritingList(state: TableState) {
  const { writing } = useUseCases()
  const sortFields = writingSortFields(writing.catalog.capabilities)
  const query = useMemo(() => toWritingQuery(state, sortFields), [state, sortFields])
  const result = useQuery({
    queryKey: writingKeys.list(query),
    queryFn: () => writing.catalog.listItems(query),
    placeholderData: keepPreviousData,
    retry: false,
  })
  return { query, result }
}
