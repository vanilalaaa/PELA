import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useUseCases } from '@/app/useCases'
import { sanitizeSort } from '@/core/application/sortContract'
import type { TableState } from '@/core/hooks/useTableUrlState'
import { LISTENING_ORDER_FIELD, listeningSortFields } from '../application/listSort'
import type { CatalogCapabilities } from '../application/ports'
import { isOrderableFilter } from '../application/reorderMode'
import type { ListeningListQuery } from '../application/types'
import { listeningKeys } from './useListeningData'

/**
 * Truy vấn danh sách từ trạng thái URL. Khi đổi thứ tự được (`reorder`) và lọc đủ thì tải cả nhóm (orderIndex, tối đa 50 + 1 để biết
 * có vượt không). Sắp xếp ngoài trường của chế độ hiện tại (link cũ, chế độ API chưa có `sort`) bị bỏ, không gửi lên server.
 */
export function toListQuery(state: TableState, capabilities: CatalogCapabilities): ListeningListQuery {
  const filter = { topic: state.selects.topic ?? null, cefrLevel: state.selects.cefrLevel ?? null, status: (state.selects.status as 'published' | 'retired' | null) ?? null, q: state.q }
  if (capabilities.reorder && isOrderableFilter(filter)) return { ...filter, sort: { field: LISTENING_ORDER_FIELD, dir: 'asc' }, page: 1, pageSize: 51 }
  return { ...filter, sort: sanitizeSort(state.sort, listeningSortFields(capabilities)), page: state.page, pageSize: state.pageSize }
}

/** Danh sách bài nghe: giữ dữ liệu cũ chỉ khi đang tải; lỗi của truy vấn hiện tại thì báo lỗi, không hiện dữ liệu trang trước. */
export function useListeningList(state: TableState) {
  const { listening } = useUseCases()
  const { capabilities } = listening.catalog
  const query = useMemo(() => toListQuery(state, capabilities), [state, capabilities])
  const result = useQuery({
    queryKey: listeningKeys.list(query),
    queryFn: () => listening.catalog.listClips(query),
    placeholderData: keepPreviousData,
    retry: false,
  })
  return { query, result }
}
