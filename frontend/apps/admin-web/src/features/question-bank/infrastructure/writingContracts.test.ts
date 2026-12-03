import { validateWritingItem } from '@pela/domain'
import adminData from '@pela/fixtures/mock/writing-admin.json'
import sampleCopy from '@pela/fixtures/mock/writing-import.txt?raw'
import listeningAdmin from '@pela/fixtures/mock/listening-admin.json'
import sampleOriginal from '../../../../../../../docs/content/writing/Writing-Prompts-A1.txt?raw'
import { describe, expect, it } from 'vitest'
import { parsePromptLines } from './mock/mockWritingExtract'
import { toSavedItem } from './writingMappers'

describe('hợp đồng fixture Writing', () => {
  it('bản chép tệp mẫu trong @pela/fixtures giống từng byte với docs/content/writing/Writing-Prompts-A1.txt', () => {
    expect(sampleCopy).toBe(sampleOriginal)
  })

  it('Listening và Writing dùng chung một danh sách 7 topic (quyết định 5)', () => {
    expect(adminData.topics).toHaveLength(7)
    expect(listeningAdmin.topics).toEqual(adminData.topics)
  })

  it('mỗi đề seed qua mapper không lỗi và hợp lệ theo bộ kiểm dùng chung', () => {
    expect(adminData.seedItems.length).toBeGreaterThan(20)
    for (const s of adminData.seedItems) {
      const item = toSavedItem({ ...s, status: s.status as 'active' | 'retired', createdAt: '2026-11-01T00:00:00Z', retiredAt: null })
      expect(item.itemId).toBe(s.itemId)
      expect(validateWritingItem({ ...item, noteSource: 'file', duplicates: [] }, { topics: adminData.topics }, 0)).toEqual([])
    }
  })

  it('tệp mẫu A1 trích đủ 28 đề, thẻ thứ 4 có ghi chú từ tệp, còn lại AI đề xuất', () => {
    const items = parsePromptLines(sampleCopy, 'A1')
    expect(items).toHaveLength(28)
    expect(items.map((i) => i.noteSource).slice(0, 5)).toEqual(['ai', 'ai', 'ai', 'file', 'ai'])
    expect(items.every((i) => i.minWords === 20 && i.maxWords === 40)).toBe(true)
  })
})
