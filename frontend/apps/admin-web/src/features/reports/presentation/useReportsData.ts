import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { useUseCases } from '@/app/useCases'
import type { TableState } from '@/core/hooks/useTableUrlState'
import type { AppCategory, AppReportQuery, AppSource, ReportGroup, ReportReason, UserReportQuery } from '../application/types'

export const reportsKeys = {
  all: ['reports'] as const,
  userList: (q: unknown) => ['reports', 'user', 'list', q] as const,
  userDetail: (id: string) => ['reports', 'user', 'detail', id] as const,
  target: (userId: string) => ['reports', 'target', userId] as const,
  appList: (q: unknown) => ['reports', 'app', 'list', q] as const,
  appDetail: (id: string) => ['reports', 'app', 'detail', id] as const,
}

export type ReportTab = 'user' | 'app'

/**
 * Tab, nhóm và report đang mở nằm trên URL: `?tab=app` (mặc định user), `?group=closed` (mặc định open), `?report=:id` (drawer).
 * Đổi tab hoặc nhóm bỏ mọi bộ lọc, trang và drawer của tab cũ; mở drawer đẩy lịch sử (Back đóng drawer), đóng drawer thay thế.
 */
export function useReportsParams() {
  const [params, setParams] = useSearchParams()
  const tab: ReportTab = params.get('tab') === 'app' ? 'app' : 'user'
  const group: ReportGroup = params.get('group') === 'closed' ? 'closed' : 'open'
  const reportId = params.get('report')
  const setTab = useCallback((next: ReportTab) => setParams(next === 'app' ? { tab: 'app' } : {}), [setParams])
  const setGroup = useCallback(
    (next: ReportGroup) => {
      const out = new URLSearchParams()
      if (tab === 'app') out.set('tab', 'app')
      if (next === 'closed') out.set('group', 'closed')
      setParams(out)
    },
    [setParams, tab],
  )
  const openReport = useCallback(
    (id: string) =>
      setParams((prev) => {
        const out = new URLSearchParams(prev)
        out.set('report', id)
        return out
      }),
    [setParams],
  )
  const closeReport = useCallback(
    () =>
      setParams(
        (prev) => {
          const out = new URLSearchParams(prev)
          out.delete('report')
          return out
        },
        { replace: true },
      ),
    [setParams],
  )
  return { tab, group, reportId, setTab, setGroup, openReport, closeReport }
}

export function toUserReportQuery(state: TableState, group: ReportGroup): UserReportQuery {
  return { group, reason: (state.selects.reason as ReportReason | null) ?? null, from: state.from, to: state.to, sort: state.sort, page: state.page, pageSize: state.pageSize }
}

export function toAppReportQuery(state: TableState, group: ReportGroup): AppReportQuery {
  return {
    group,
    category: (state.selects.category as AppCategory | null) ?? null,
    source: (state.selects.source as AppSource | null) ?? null,
    from: state.from,
    to: state.to,
    sort: state.sort,
    page: state.page,
    pageSize: state.pageSize,
  }
}

/** Danh sách report người dùng: giữ dữ liệu cũ chỉ khi đang tải; lỗi của truy vấn hiện tại thì báo lỗi, không hiện dữ liệu trang trước. */
export function useUserReportsList(state: TableState, group: ReportGroup) {
  const { reports } = useUseCases()
  const query = useMemo(() => toUserReportQuery(state, group), [state, group])
  const result = useQuery({ queryKey: reportsKeys.userList(query), queryFn: () => reports.listUser(query), placeholderData: keepPreviousData, retry: false })
  return { query, result }
}

export function useUserReport(id: string | null) {
  const { reports } = useUseCases()
  return useQuery({ queryKey: reportsKeys.userDetail(id ?? ''), queryFn: () => reports.getUser(id!), enabled: id !== null, retry: false })
}

/** Chi tiết tài khoản của người bị report: ngày hết hạn đình chỉ khi report không kèm (API-74) và lịch sử report (GAP-127); hỏi với mọi tài khoản chưa xóa. */
export function useTargetAccount(userId: string, enabled: boolean) {
  const { reports } = useUseCases()
  return useQuery({ queryKey: reportsKeys.target(userId), queryFn: () => reports.targetAccount(userId), enabled, retry: false })
}

export function useAppReportsList(state: TableState, group: ReportGroup) {
  const { reports } = useUseCases()
  const query = useMemo(() => toAppReportQuery(state, group), [state, group])
  const result = useQuery({ queryKey: reportsKeys.appList(query), queryFn: () => reports.listApp(query), placeholderData: keepPreviousData, retry: false })
  return { query, result }
}

export function useAppReport(id: string | null) {
  const { reports } = useUseCases()
  return useQuery({ queryKey: reportsKeys.appDetail(id ?? ''), queryFn: () => reports.getApp(id!), enabled: id !== null, retry: false })
}

/** Làm mới mọi thứ của Report (danh sách, chi tiết, số đếm) sau khi dữ liệu đổi. */
export function useInvalidateReports() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: reportsKeys.all })
}
