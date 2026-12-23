import type { AudioState, ImportJob, JobClip } from '../application/types'

/** Dữ liệu dựng sẵn cho test của trang Listening. */
export const jobClip = (code = 'A1-01', audio: AudioState = 'none'): JobClip => ({
  draft: {
    clipCode: code,
    row: 2,
    title: `Title ${code}`,
    topic: 'Daily Life',
    cefrLevel: 'A1',
    voices: { A: 'Kore', B: 'Puck' },
    lines: [
      { row: 2, speaker: 'A', en: 'Hello there.', vi: 'Xin chao.' },
      { row: 3, speaker: 'B', en: 'Hi, how are you?', vi: 'Chao, ban khoe khong?' },
    ],
    questions: [{ row: 4, type: 'choose_heard', text: 'How does B greet A?', options: ['Hi', 'Bye', 'No', 'Yes'], answer: 'A', explanation: 'B greets A.' }],
  },
  audio: {
    state: audio,
    durationSec: audio === 'ready' || audio === 'stale' ? 12 : null,
    audioUrl: audio === 'ready' || audio === 'stale' ? 'data:audio/wav;base64,AAAA' : null,
    fingerprint: audio === 'none' ? null : 'f1',
    error: audio === 'failed' ? 'TTS_FAILED' : null,
  },
  savedClipId: null,
})

export const job = (over: Partial<ImportJob> = {}): ImportJob => ({
  jobId: 'e0b00000-0000-4000-8000-000000001001',
  status: 'preview_ready',
  attempts: 0,
  error: null,
  createdAt: '2026-11-01T10:00:00.000Z',
  finishedAt: null,
  clips: [jobClip('A1-01'), jobClip('A1-02')],
  issues: [],
  ...over,
  clipCount: over.clipCount ?? (over.clips ?? [0, 1]).length,
})
