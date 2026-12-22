import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { resolveActionFilter } from '@/core/application/adminActivity'
import { useUseCases } from '@/app/useCases'
import type { TableState } from '@/core/hooks/useTableUrlState'
import type { ActivityQuery } from '../application/types'

export const activityKeys = {
  all: ['activity-log'] as const,
  list: (q: unknown) => ['activity-log', 'list', q] as const,
  admins: ['activity-log', 'admins'] as const,
}

/** Truy vấn từ trạng thái URL; cả nhóm hành động chỉ được gửi khi server hỗ trợ (API-69), không thì bỏ lọc nhóm. */
export function toActivityQuery(state: TableState, groupFilterSupported: boolean): ActivityQuery {
  return {
    adminId: state.selects.adminId ?? null,
    actionTypes: resolveActionFilter(state.selects.actionType ?? null, groupFilterSupported),
    from: state.from,
    to: state.to,
    page: state.page,
    pageSize: state.pageSize,
  }
}

/** Danh sách Nhật ký: giữ dữ liệu cũ chỉ khi đang tải; lỗi của truy vấn hiện tại thì báo lỗi. */
export function useActivityList(state: TableState) {
  const { activityLog } = useUseCases()
  const query = useMemo(() => toActivityQuery(state, activityLog.capabilities.actionGroupFilter), [state, activityLog])
  const result = useQuery({ queryKey: activityKeys.list(query), queryFn: () => activityLog.list(query), placeholderData: keepPreviousData, retry: false })
  return { query, result }
}

/** Danh sách Admin cho ô lọc (nhỏ, tải một lần). */
export function useAdminOptions() {
  const { activityLog } = useUseCases()
  return useQuery({ queryKey: activityKeys.admins, queryFn: () => activityLog.admins(), staleTime: 60_000, retry: false })
}
