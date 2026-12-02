import { describe, expect, it } from 'vitest'
import { isPlayableAudioUrl, toAudio, toImportJob, toListItem, toSavedClip, type ImportJobDto } from './listeningMappers'

describe('toAudio: ánh xạ audio.status (B.8) và audio.current (openapi)', () => {
  it('không có audio → none', () => expect(toAudio(undefined).state).toBe('none'))
  it('status failed/none giữ nguyên', () => {
    expect(toAudio({ status: 'failed', error: 'TTS_FAILED' })).toMatchObject({ state: 'failed', error: 'TTS_FAILED' })
    expect(toAudio({ status: 'none' }).state).toBe('none')
  })
  it('không đọc "generating" từ server (backend tạo audio đồng bộ, API-39): giá trị lạ rơi về ready/stale theo current', () => {
    expect(toAudio({ status: 'generating', current: true } as never).state).toBe('ready')
    expect(toAudio({ status: 'generating', current: false } as never).state).toBe('stale')
  })
  it('audio khớp nhưng thiếu audioUrl vẫn là ready (URL null)', () => {
    expect(toAudio({ status: 'ready', current: true, fingerprint: 'f', durationSec: 5 })).toMatchObject({ state: 'ready', audioUrl: null, durationSec: 5 })
  })
  it('ready + current=false → stale (cần tạo lại); ready + current=true → ready', () => {
    expect(toAudio({ status: 'ready', current: false, fingerprint: 'f' }).state).toBe('stale')
    expect(toAudio({ status: 'ready', current: true, fingerprint: 'f', durationSec: 12, audioUrl: 'https://x/a.wav' })).toMatchObject({ state: 'ready', durationSec: 12, audioUrl: 'https://x/a.wav' })
  })
  it('chưa có status (openapi hiện có): current quyết định', () => {
    expect(toAudio({ current: true, fingerprint: 'f' }).state).toBe('ready')
    expect(toAudio({ current: false, fingerprint: 'f' }).state).toBe('stale')
    expect(toAudio({ fingerprint: 'f' }).state).toBe('ready')
  })
  it('pending:// và rỗng không bao giờ là URL phát được', () => {
    expect(isPlayableAudioUrl('pending://')).toBe(false)
    expect(isPlayableAudioUrl('')).toBe(false)
    expect(isPlayableAudioUrl(null)).toBe(false)
    expect(isPlayableAudioUrl('https://x/a.wav')).toBe(true)
    expect(toAudio({ status: 'ready', audioUrl: 'pending://' }).audioUrl).toBeNull()
  })
})

describe('toImportJob', () => {
  const dto: ImportJobDto = {
    jobId: 'j1',
    kind: 'listening_csv',
    status: 'preview_ready',
    attempts: 2,
    createdAt: '2026-11-01T00:00:00Z',
    clips: [{ clip: { clipCode: 'A', title: 'T', topic: 'Travel', cefrLevel: 'A2', voices: { A: 'Kore' }, lines: [{ speaker: 'A', en: 'hi' }], questions: [{ type: 'choose_heard', options: ['a', 'b', 'c', 'd'], answer: 'A' }] }, audio: null }],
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
  it('dòng danh sách: audioStatus missing → hasAudio=false', () => {
    const item = { clipId: 'c', title: 't', topic: 'x', cefrLevel: 'A1' as const, questionCount: 3, durationSec: null, orderIndex: 2, status: 'published' as const, createdAt: '2026-11-01T00:00:00Z' }
    expect(toListItem({ ...item, audioStatus: 'missing' }).hasAudio).toBe(false)
    expect(toListItem({ ...item, audioStatus: 'ready' })).toMatchObject({ hasAudio: true, questionCount: 3 })
  })
})
