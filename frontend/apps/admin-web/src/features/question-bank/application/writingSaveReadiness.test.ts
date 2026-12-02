import { describe, expect, it } from 'vitest'
import { errorItemCount, writingSaveBlock } from './writingSaveReadiness'

const issue = (itemIndex: number, code = 'TEXT_REQUIRED') => ({ itemIndex, field: 'text' as const, code })

describe('writingSaveBlock', () => {
  it('còn sửa được, có thẻ, hết lỗi → bật', () => expect(writingSaveBlock('preview_ready', 3, [])).toBeNull())
  it('còn lỗi → "Còn {n} lỗi"', () => expect(writingSaveBlock('preview_ready', 3, [issue(0), issue(0, 'TOPIC_REQUIRED'), issue(2)])).toEqual({ kind: 'issues', count: 3 }))
  it('không còn thẻ nào → noItems (ưu tiên hơn lỗi)', () => expect(writingSaveBlock('preview_ready', 0, [issue(0)])).toEqual({ kind: 'noItems' }))
  it('job không còn sửa được → chỉ xem', () => {
    for (const s of ['saved', 'cancelled', 'failed', 'queued', 'processing'] as const) expect(writingSaveBlock(s, 3, [])).toEqual({ kind: 'readOnly' })
  })
  it('errorItemCount đếm số thẻ có lỗi', () => expect(errorItemCount([issue(0), issue(0, 'X'), issue(2)])).toBe(2))
})
