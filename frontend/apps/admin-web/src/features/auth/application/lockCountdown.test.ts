import { describe, expect, it } from 'vitest'
import { lockWait } from './lockCountdown'

const UNTIL = '2026-12-01T00:15:00Z'
const at = (iso: string) => Date.parse(iso)

describe('lockWait', () => {
  it('từ 1 phút trở lên: theo phút, làm tròn lên', () => {
    expect(lockWait(UNTIL, 0, at('2026-12-01T00:00:00Z'))).toEqual({ unit: 'minutes', count: 15 })
    expect(lockWait(UNTIL, 0, at('2026-12-01T00:00:01Z'))).toEqual({ unit: 'minutes', count: 15 })
    expect(lockWait(UNTIL, 0, at('2026-12-01T00:13:59Z'))).toEqual({ unit: 'minutes', count: 2 })
    expect(lockWait(UNTIL, 0, at('2026-12-01T00:14:00Z'))).toEqual({ unit: 'minutes', count: 1 })
  })
  it('dưới 1 phút: đổi sang giây', () => {
    expect(lockWait(UNTIL, 0, at('2026-12-01T00:14:01Z'))).toEqual({ unit: 'seconds', count: 59 })
    expect(lockWait(UNTIL, 0, at('2026-12-01T00:14:59Z'))).toEqual({ unit: 'seconds', count: 1 })
  })
  it('hết hạn hoặc không có mốc → null', () => {
    expect(lockWait(UNTIL, 0, at('2026-12-01T00:15:00Z'))).toBeNull()
    expect(lockWait(UNTIL, 0, at('2026-12-01T01:00:00Z'))).toBeNull()
    expect(lockWait(null, 0, 0)).toBeNull()
  })
  it('bù lệch giờ máy bằng độ lệch của server', () => {
    // máy chậm 2 phút: giờ server = giờ máy + 120000
    expect(lockWait(UNTIL, 120_000, at('2026-12-01T00:00:00Z'))).toEqual({ unit: 'minutes', count: 13 })
    // máy nhanh 5 phút: giờ server = giờ máy - 5 phút = 00:05, còn 10 phút
    expect(lockWait(UNTIL, -300_000, at('2026-12-01T00:10:00Z'))).toEqual({ unit: 'minutes', count: 10 })
  })
})
