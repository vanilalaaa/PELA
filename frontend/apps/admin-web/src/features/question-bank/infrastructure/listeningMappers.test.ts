import { describe, expect, it } from 'vitest'
import { isPlayableAudioUrl, toAudio, toImportJob, toListItem, toSavedClip, type ImportJobDto } from './listeningMappers'

describe('toAudio: audioStatus của openapi (API-39)', () => {
  it('missing hoặc không có audio → none', () => {
    expect(toAudio('missing', null).state).toBe('none')
    expect(toAudio('ready', null).state).toBe('none')
  })
  it('ready → ready (kèm URL, thời lượng); thiếu URL ký vẫn là ready', () => {
    expect(toAudio('ready', { fingerprint: 'f', durationSec: 12, current: true, audioUrl: 'https://x/a.wav' })).toMatchObject({ state: 'ready', durationSec: 12, audioUrl: 'https://x/a.wav' })
    expect(toAudio('ready', { fingerprint: 'f', durationSec: 5, current: true })).toMatchObject({ state: 'ready', audioUrl: null })
  })
  it('out_of_date → stale: nội dung (lời thoại, giọng, cấp) đã đổi, cần tạo lại audio', () => {
    expect(toAudio('out_of_date', { fingerprint: 'f', current: false }).state).toBe('stale')
  })
  it('pending:// và rỗng không bao giờ là URL phát được', () => {
    expect(isPlayableAudioUrl('pending://')).toBe(false)
    expect(isPlayableAudioUrl('')).toBe(false)
    expect(isPlayableAudioUrl(null)).toBe(false)
    expect(isPlayableAudioUrl('https://x/a.wav')).toBe(true)
    expect(toAudio('ready', { audioUrl: 'pending://', current: true }).audioUrl).toBeNull()
  })
})

describe('toImportJob', () => {
  const dto: ImportJobDto = {
    jobId: 'j1',
    kind: 'listening_csv',
    status: 'preview_ready',
    attempts: 2,
    createdAt: '2026-11-01T00:00:00Z',
    clips: [{ clip: { clipCode: 'A', title: 'T', topic: 'Travel', cefrLevel: 'A2', voices: { A: 'Kore' }, lines: [{ speaker: 'A', en: 'hi' }], questions: [{ type: 'choose_heard', options: ['a', 'b', 'c', 'd'], answer: 'A' }] }, audioStatus: 'missing', audio: null }],
    warnings: [{ clipIndex: 0, row: 3, column: 'title', code: 'TITLE_REQUIRED', message: 'm' }, { code: 'NO_CLIPS', message: 'm' }],
  }
  it('điền mặc định cho trường thiếu, giữ lỗi theo dòng và cột', () => {
    const job = toImportJob(dto)
    expect(job).toMatchObject({ jobId: 'j1', status: 'preview_ready', attempts: 2, error: null, finishedAt: null })
    expect(job.clips[0]!.draft).toMatchObject({ clipCode: 'A', row: null, lines: [{ row: null, speaker: 'A', en: 'hi', vi: '' }] })
    expect(job.clips[0]!.draft.questions[0]).toMatchObject({ text: '', explanation: '' })
    expect(job.clips[0]!.audio.state).toBe('none')
    expect(job.issues).toEqual([
      { clipIndex: 0, row: 3, column: 'title', code: 'TITLE_REQUIRED', message: 'm' },
      { clipIndex: null, row: null, column: null, code: 'NO_CLIPS', message: 'm' },
    ])
  })
})

describe('toSavedClip và toListItem', () => {
  const base = {
    clipId: 'c1',
    title: 'T',
    topic: 'Travel',
    cefrLevel: 'A2' as const,
    orderIndex: 1,
    status: 'published' as const,
    voices: {},
    lines: [{ speaker: 'Agent', en: 'hi', vi: 'chào' }],
    questions: [{ questionId: 'q1', type: 'dialogue_question' as const, text: 'Q?', options: ['a', 'b', 'c', 'd'], answer: 'B' as const, explanation: 'x', status: 'active' as const }],
    audioFingerprint: '',
  }
  it('dev seed: audio_url pending:// và voice_config rỗng → hasAudio=false, audioUrl=null', () => {
    expect(toSavedClip({ ...base, audioUrl: 'pending://' })).toMatchObject({ hasAudio: false, audioUrl: null })
    expect(toSavedClip({ ...base, audioUrl: null })).toMatchObject({ hasAudio: false, audioUrl: null })
    // có URL nhưng voice_config rỗng vẫn coi là chưa có audio hợp lệ
    expect(toSavedClip({ ...base, audioUrl: 'https://x/a.wav' })).toMatchObject({ hasAudio: false, audioUrl: null })
  })
  it('có audio và giọng → hasAudio=true', () => {
    expect(toSavedClip({ ...base, voices: { Agent: 'Kore' }, audioUrl: 'https://x/a.wav', durationSec: 9 })).toMatchObject({ hasAudio: true, audioUrl: 'https://x/a.wav', durationSec: 9 })
  })
  it('câu hỏi retired → active=false', () => {
    expect(toSavedClip({ ...base, audioUrl: null, questions: [{ ...base.questions[0]!, status: 'retired' }] }).questions[0]!.active).toBe(false)
  })
  it('dòng danh sách (openapi): itemId → clipId, active → published; trường API-77 có thì đọc, không có thì null', () => {
    const row = { itemId: 'c', skill: 'listening' as const, title: 't', topic: 'x', cefrLevel: 'A1', status: 'active' as const, questionCount: 3, createdAt: '2026-11-01T00:00:00Z' }
    expect(toListItem(row)).toMatchObject({ clipId: 'c', status: 'published', hasAudio: null, durationSec: null, orderIndex: null, questionCount: 3 })
    expect(toListItem({ ...row, status: 'retired', audioStatus: 'missing', durationSec: 30, orderIndex: 2 })).toMatchObject({ status: 'retired', hasAudio: false, durationSec: 30, orderIndex: 2 })
    expect(toListItem({ ...row, audioStatus: 'ready' }).hasAudio).toBe(true)
  })

})
