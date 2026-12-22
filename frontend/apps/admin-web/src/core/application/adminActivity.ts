import type { components } from '@pela/api-contract'

/** Một dòng Nhật ký thao tác Admin (BR-35, schema `AdminLogEntry`), đã đổi tên trường cho giao diện. */
export interface ActivityEntry {
  logId: string
  adminId: string
  adminName: string | null
  actionType: string
  targetEntity: string
  targetId: string | null
  detail: Record<string, unknown>
  actedAt: string
}

export type ActivityEntryDto = components['schemas']['AdminLogEntry']

export function toActivityEntry(dto: ActivityEntryDto): ActivityEntry {
  return {
    logId: dto.logId,
    adminId: dto.adminId,
    adminName: dto.adminName ?? null,
    actionType: dto.actionType,
    targetEntity: dto.targetEntity,
    targetId: dto.targetId ?? null,
    detail: dto.detail && typeof dto.detail === 'object' ? dto.detail : {},
    actedAt: dto.actedAt,
  }
}

/** Chín nhóm hành động đã chốt (ADMIN-FLOW-12), theo thứ tự hiện trong bộ lọc. */
export const ACTION_GROUPS = ['create', 'update', 'delete', 'publish', 'retire', 'suspend', 'unsuspend', 'ignoreReport', 'resolveReport'] as const
export type ActionGroup = (typeof ACTION_GROUPS)[number]

/**
 * Các `actionType` mà backend ghi vào `admin_action_log` hiện nay (tìm trong `audit.record(...)`), mỗi loại thuộc đúng một nhóm.
 * Backend chỉ lọc theo đúng một `actionType` (API-69); nhãn tiếng Việt ở vi.json `activity.type.<actionType với "." thành "_">`.
 * Nhóm của `import.*`, `survey_mapping.update`, `admin.update_profile` là đề xuất của FE (GAP-113).
 */
export const ACTION_TYPES = [
  { type: 'question.create', group: 'create' },
  { type: 'listening_clip.create', group: 'create' },
  { type: 'import_job.save', group: 'create' },
  { type: 'import.create', group: 'create' },
  { type: 'roadmap.import_save', group: 'create' },
  { type: 'question.update', group: 'update' },
  { type: 'listening_clip.update', group: 'update' },
  { type: 'listening_clip.reorder', group: 'update' },
  { type: 'topic.update', group: 'update' },
  { type: 'survey_mapping.update', group: 'update' },
  { type: 'admin.update_profile', group: 'update' },
  { type: 'import.update_preview', group: 'update' },
  { type: 'import.reprocess', group: 'update' },
  { type: 'import.cancel', group: 'update' },
  { type: 'user.delete', group: 'delete' },
  { type: 'topic.delete', group: 'delete' },
  { type: 'topic.publish', group: 'publish' },
  { type: 'question.retire', group: 'retire' },
  { type: 'listening_clip.retire', group: 'retire' },
  { type: 'user.suspend', group: 'suspend' },
  { type: 'report.ban', group: 'suspend' },
  { type: 'user.unsuspend', group: 'unsuspend' },
  { type: 'report.ignore', group: 'ignoreReport' },
  { type: 'report.auto_close', group: 'ignoreReport' },
  { type: 'app_report.dismiss', group: 'ignoreReport' },
  { type: 'app_report.resolve', group: 'resolveReport' },
] as const satisfies readonly { type: string; group: ActionGroup }[]

export type KnownActionType = (typeof ACTION_TYPES)[number]['type']

const GROUP_OF = new Map<string, ActionGroup>(ACTION_TYPES.map((a) => [a.type, a.group]))

/** Nhóm của một `actionType`; loại chưa biết (backend thêm sau) trả null. */
export const actionGroupOf = (actionType: string): ActionGroup | null => GROUP_OF.get(actionType) ?? null

/** Các `actionType` của một nhóm, theo thứ tự khai báo. */
export const actionTypesOf = (group: ActionGroup): string[] => ACTION_TYPES.filter((a) => a.group === group).map((a) => a.type)

/** Khóa i18n của một `actionType` ("user.suspend" → "user_suspend"; dấu chấm là dấu phân cấp của i18next). */
export const actionTypeKey = (actionType: string): string => actionType.replace(/\./g, '_')

/** Giá trị trên URL và ô chọn của bộ lọc: `group:<nhóm>` (chỉ mock, tới khi có API-69) hoặc một `actionType`. */
export const GROUP_PREFIX = 'group:'
export const groupFilterValue = (group: ActionGroup): string => `${GROUP_PREFIX}${group}`

/** Giải mã giá trị bộ lọc thành danh sách `actionType` để gửi; nhóm chỉ được mở khi server hỗ trợ lọc theo nhóm. */
export function resolveActionFilter(value: string | null, groupFilterSupported: boolean): string[] | null {
  if (!value) return null
  if (!value.startsWith(GROUP_PREFIX)) return [value]
  const group = value.slice(GROUP_PREFIX.length)
  if (!groupFilterSupported || !(ACTION_GROUPS as readonly string[]).includes(group)) return null
  return actionTypesOf(group as ActionGroup)
}

/** Rút gọn id dài để hiện ở cột Đối tượng ("5a3d0000-…-0007" → "5a3d0000"); id ngắn giữ nguyên. */
export function shortId(id: string | null): string {
  if (!id) return ''
  return id.length > 12 ? id.slice(0, 8) : id
}

export interface DetailChange {
  field: string
  before: string | null
  after: string | null
}

/**
 * Nội dung hộp Chi tiết: bảng trước/sau và lý do nếu `detail` có, cùng danh sách khóa–giá trị của mọi khóa còn lại
 * (vd. `ragCacheExpired`, `duplicates` nằm cạnh `before`/`after`); `detail` không có trước/sau thì mọi khóa vào danh sách (đến khi có API-70).
 */
export interface DetailView {
  changes: DetailChange[]
  reason: string | null
  /** Các khóa của `detail` chưa hiện ở bảng trước/sau hay lý do. */
  rows: { key: string; value: string }[]
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Giá trị đơn giản thì giữ nguyên chữ; null/undefined → null; đối tượng và mảng thành JSON gọn. */
export function stringifyValue(v: unknown): string | null {
  if (v === null || v === undefined) return null
  if (typeof v === 'string') return v
  if (typeof v === 'number' || typeof v === 'boolean') return String(v)
  return JSON.stringify(v)
}

export function toDetailView(detail: Record<string, unknown>): DetailView {
  const reason = typeof detail.reason === 'string' && detail.reason.trim() !== '' ? detail.reason : null
  let changes: DetailChange[] = []
  // Khóa đã hiện ở bảng trước/sau hoặc dòng lý do; mọi khóa khác vào danh sách khóa–giá trị.
  const shown = new Set<string>(typeof detail.reason === 'string' ? ['reason'] : [])

  if (Array.isArray(detail.changes)) {
    // Hình dạng đề xuất ở API-70: changes [{field, before, after}].
    changes = detail.changes.filter(isRecord).map((c) => ({ field: String(c.field ?? ''), before: stringifyValue(c.before), after: stringifyValue(c.after) }))
    shown.add('changes')
  } else if (isRecord(detail.before) || isRecord(detail.after)) {
    const before = isRecord(detail.before) ? detail.before : {}
    const after = isRecord(detail.after) ? detail.after : {}
    const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])]
    changes = keys
      .map((field) => ({ field, before: stringifyValue(before[field]), after: stringifyValue(after[field]) }))
      .filter((c) => c.before !== c.after)
    shown.add('before').add('after')
  } else if ('before' in detail || 'after' in detail) {
    changes = [{ field: '', before: stringifyValue(detail.before), after: stringifyValue(detail.after) }]
    shown.add('before').add('after')
  }

  const rows = Object.entries(detail)
    .filter(([key]) => !shown.has(key))
    .map(([key, value]) => ({ key, value: stringifyValue(value) ?? '' }))
  return { changes, reason, rows }
}
