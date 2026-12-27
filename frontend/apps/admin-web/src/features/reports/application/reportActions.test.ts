import { describe, expect, it } from 'vitest'
import { appVersionText, canBanReport, canIgnoreReport, canViewTargetAccount, relatedItemPath, needsTargetLookup, reportHistoryView, screenAndVersion } from './reportActions'
import type { TargetStatus, UserReport } from './types'

const report = (status: UserReport['status'], target: TargetStatus): UserReport => ({
  reportId: 'r1',
  createdAt: '2026-12-01T00:00:00+07:00',
  reason: 'spam',
  note: null,
  status,
  reporter: { userId: 'a', fullName: 'A', avatarUrl: null },
  target: { userId: 'b', fullName: target === 'deleted' ? null : 'B', avatarUrl: null, username: null, status: target, suspendedUntil: null },
  openReportsAboutTarget: 1,
  action: null,
  banDays: null,
  resolvedAt: null,
})

describe('luật thao tác Report theo trạng thái', () => {
  it('Đình chỉ chỉ khi report còn mở và người bị report đang hoạt động', () => {
    expect(canBanReport(report('open', 'active'))).toBe(true)
    expect(canBanReport(report('open', 'suspended'))).toBe(false)
    expect(canBanReport(report('open', 'pending_deletion'))).toBe(false)
    expect(canBanReport(report('open', 'deleted'))).toBe(false)
    expect(canBanReport(report('actioned', 'active'))).toBe(false)
    expect(canBanReport(report('dismissed', 'active'))).toBe(false)
  })

  it('Bỏ qua khi report còn mở, kể cả người bị report đang bị đình chỉ hoặc chờ xóa', () => {
    for (const s of ['active', 'suspended', 'pending_deletion'] as const) expect(canIgnoreReport(report('open', s))).toBe(true)
    expect(canIgnoreReport(report('dismissed', 'active'))).toBe(false)
    expect(canIgnoreReport(report('actioned', 'suspended'))).toBe(false)
  })

  it('Xem tài khoản khi tài khoản còn tồn tại (kể cả chờ xóa); đã xóa hẳn thì không', () => {
    expect(canViewTargetAccount(report('open', 'pending_deletion'))).toBe(true)
    expect(canViewTargetAccount(report('actioned', 'suspended'))).toBe(true)
    expect(canViewTargetAccount(report('dismissed', 'deleted'))).toBe(false)
  })

  it('đường dẫn Question Bank chỉ có cho loại đã có trang; loại khác ẩn nút', () => {
    expect(relatedItemPath({ kind: 'clip', id: 'abc', title: null })).toBe('/question-bank/listening/abc')
    expect(relatedItemPath({ kind: 'question', id: 'abc', title: null })).toBeNull()
    expect(relatedItemPath(null)).toBeNull()
  })
})

describe('needsTargetLookup', () => {
  it('chỉ khi đang bị đình chỉ mà server không trả ngày hết hạn (API-74)', () => {
    expect(needsTargetLookup({ status: 'suspended', suspendedUntil: undefined })).toBe(true)
    expect(needsTargetLookup({ status: 'suspended', suspendedUntil: null })).toBe(false)
    expect(needsTargetLookup({ status: 'suspended', suspendedUntil: '2026-12-30T00:00:00Z' })).toBe(false)
    expect(needsTargetLookup({ status: 'active', suspendedUntil: undefined })).toBe(false)
  })
})

describe('reportHistoryView (GAP-127)', () => {
  const ten = Array.from({ length: 10 }, (_, i) => i)
  it('thu gọn: 3 dòng đầu, còn lại đếm để "Xem thêm"; không có liên kết trang tài khoản', () => {
    expect(reportHistoryView(ten, 12, false)).toEqual({ shown: [0, 1, 2], hidden: 7, onAccount: false })
    expect(reportHistoryView([0, 1], 2, false)).toEqual({ shown: [0, 1], hidden: 0, onAccount: false })
  })
  it('mở rộng: hiện hết; tổng nhiều hơn số server trả (tối đa 10) thì chỉ sang trang tài khoản', () => {
    expect(reportHistoryView(ten, 12, true)).toEqual({ shown: ten, hidden: 0, onAccount: true })
    expect(reportHistoryView(ten, 10, true).onAccount).toBe(false)
  })
})

describe('screenAndVersion (GAP-128)', () => {
  it('đủ hai phần, thiếu một phần, thiếu cả hai', () => {
    expect(screenAndVersion({ screen: 'Luyện nghe', appVersion: '1.4.2' })).toEqual({ screen: 'Luyện nghe', version: '1.4.2' })
    expect(screenAndVersion({ screen: ' ', appVersion: '1.4.2' })).toEqual({ screen: null, version: '1.4.2' })
    expect(screenAndVersion({ screen: 'Hồ sơ', appVersion: '' })).toEqual({ screen: 'Hồ sơ', version: null })
    expect(screenAndVersion({ screen: '', appVersion: '' })).toBeNull()
  })
})

describe('appVersionText (drawer báo lỗi)', () => {
  it('đủ phiên bản và nền tảng, thiếu nền tảng, chỉ có nền tảng, thiếu cả hai (không còn "()")', () => {
    expect(appVersionText({ appVersion: '0.1.0', platform: 'android' })).toBe('0.1.0 (android)')
    expect(appVersionText({ appVersion: '0.1.0', platform: ' ' })).toBe('0.1.0')
    expect(appVersionText({ appVersion: '', platform: 'ios' })).toBe('(ios)')
    expect(appVersionText({ appVersion: ' ', platform: '' })).toBeNull()
  })
})
