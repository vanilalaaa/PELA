import type { Schemas } from '@pela/api-contract'
import { analyzeListeningCsv, DEFAULT_LISTENING_RULES } from '@pela/domain'
import adminData from '@pela/fixtures/mock/listening-admin.json'
import errorsCsv from '@pela/fixtures/mock/listening-import-errors.csv?raw'
import badColumnsCsv from '@pela/fixtures/mock/listening-import-bad-columns.csv?raw'
import noUrlCsv from '@pela/fixtures/mock/listening-import-nourl.csv?raw'
import sampleCopy from '@pela/fixtures/mock/listening-import.csv?raw'
import ttsFailCsv from '@pela/fixtures/mock/listening-import-ttsfail.csv?raw'
import sampleOriginal from '../../../../../../../docs/content/listening/PELA-Listening-Import.csv?raw'
import { describe, expect, it } from 'vitest'
import { toSavedClip } from './listeningMappers'

describe('hợp đồng fixture Listening', () => {
  it('bản chép CSV mẫu trong @pela/fixtures giống từng byte với docs/content/listening/PELA-Listening-Import.csv', () => {
    expect(sampleCopy).toBe(sampleOriginal)
  })

  it('mỗi bài seed trong listening-admin.json đúng kiểu openapi AdminListeningClip và qua mapper không lỗi', () => {
    for (const clip of adminData.seedClips) {
      const dto = clip satisfies Record<string, unknown> as unknown as Schemas['AdminListeningClip']
      const domain = toSavedClip(dto)
      expect(domain.clipId).toBe(clip.clipId)
      expect(domain.hasAudio).toBe(false)
      expect(domain.audioUrl).toBeNull()
      expect(domain.questions.length).toBeGreaterThan(0)
    }
  })

  it('seed theo dev seed: Travel A2 và Work B1, người nói đặt tên, voice_config rỗng', () => {
    expect(adminData.seedClips.map((c) => [c.topic, c.cefrLevel, c.audioUrl])).toEqual([
      ['Travel', 'A2', 'pending://'],
      ['Work', 'B1', 'pending://'],
    ])
    expect(adminData.seedClips.every((c) => Object.keys(c.voices).length === 0)).toBe(true)
  })

  it('CSV mẫu đọc được, các CSV lỗi cho đúng loại lỗi, voice mẫu thuộc danh sách giọng của fixture', () => {
    const rules = { ...DEFAULT_LISTENING_RULES, voices: adminData.voices }
    const sample = analyzeListeningCsv(sampleCopy, rules)
    expect(sample.clips.length).toBeGreaterThan(adminData.savedFromSampleCsv)
    expect(sample.issues).toEqual([])
    expect(analyzeListeningCsv(badColumnsCsv, rules).issues.map((i) => i.code)).toEqual(['WRONG_COLUMNS'])
    const errors = analyzeListeningCsv(errorsCsv, rules)
    expect(errors.clips).toHaveLength(5)
    expect(errors.issues.length).toBeGreaterThan(5)
    expect(analyzeListeningCsv(ttsFailCsv, rules).issues).toEqual([])
    expect(analyzeListeningCsv(noUrlCsv, rules).issues).toEqual([])
  })
})
