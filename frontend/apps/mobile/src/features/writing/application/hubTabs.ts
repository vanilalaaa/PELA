import type { HistoryView } from './history';

/** Hai tab của Luyện viết: đề để viết, và bài đã nộp (thay màn Lịch sử riêng, FLOW-20). */
export type HubTab = 'prompts' | 'submitted';

export const HUB_TABS: readonly HubTab[] = ['prompts', 'submitted'];

/**
 * Tab mở khi vào Luyện viết: tab do màn trước yêu cầu (Kết quả → Bài đã nộp, Làm bài khác → Đề bài) thắng,
 * rồi tới tab người học chọn lần trước, mặc định Đề bài.
 */
export function resolveHubTab(requested: HubTab | null | undefined, remembered: HubTab | null | undefined): HubTab {
  return requested ?? remembered ?? 'prompts';
}

/** Trạng thái tải trang tiếp của danh sách bài đã nộp. */
export type LoadMoreState = 'idle' | 'loading' | 'failed';

/**
 * Cuộn tới cuối danh sách thì tải trang tiếp (API-53) khi: đang hiện danh sách, còn trang và không đang tải.
 * Tải trang lỗi thì không tự thử lại khi cuộn; người học bấm Thử lại.
 */
export function shouldLoadMore(view: HistoryView['kind'], hasMore: boolean, more: LoadMoreState): boolean {
  return view === 'list' && hasMore && more === 'idle';
}
