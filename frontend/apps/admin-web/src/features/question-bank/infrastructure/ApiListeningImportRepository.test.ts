// @vitest-environment node
import { createPelaClient } from '@pela/api-contract'
import { describe, expect, it } from 'vitest'
import { createApiListeningImportRepository } from './ApiListeningImportRepository'

/** Bắt body của yêu cầu để kiểm đúng những gì client gửi lên (PATCH và tạo audio của bài đã lưu). */
function capture() {
  const sent: { method: string; path: string; body: Record<string, unknown> | null }[] = []
  const clip = {
    clipId: 'c1', title: 'T', topic: 'Travel', cefrLevel: 'A2', orderIndex: 1, status: 'published', voices: { A: 'Kore' }, lines: [], questions: [], audioUrl: 'https://x/a.wav', audioFingerprint: 'f',
  }
  const fetchFn = async (req: Request) => {
    const text = await req.text()
    sent.push({ method: req.method, path: new URL(req.url).pathname, body: text ? (JSON.parse(text) as Record<string, unknown>) : null })
    return new Response(JSON.stringify(clip), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }
  return { sent, repo: createApiListeningImportRepository(createPelaClient('https://api.example.test/v1', [], { fetch: fetchFn })) }
}

describe('ApiListeningImportRepository', () => {
  it('PATCH /admin/listening/clips/{id}: chỉ gửi trường openapi nhận; topic, cefrLevel chỉ có khi đổi (API-40)', async () => {
    const { sent, repo } = capture()
    const base = {
      title: 'Mới',
      voices: { A: 'Kore' },
      lines: [{ row: null, speaker: 'A', en: 'hi', vi: 'chao' }],
      questions: [{ questionId: 'q1', text: 'Q?', options: ['a', 'b', 'c', 'd'], answer: 'A' as const, explanation: 'x', evidenceLine: 0 }],
      audioToken: 'tok',
    }
    await repo.updateClip('c1', base)
    await repo.updateClip('c1', { ...base, topic: 'Work', cefrLevel: 'B1' })
    expect(sent).toHaveLength(2)
    expect(sent[0]).toMatchObject({ method: 'PATCH', path: '/v1/admin/listening/clips/c1' })
    expect(Object.keys(sent[0]!.body!).sort()).toEqual(['audioToken', 'lines', 'questions', 'title', 'voices'])
    expect(Object.keys(sent[1]!.body!).sort()).toEqual(['audioToken', 'cefrLevel', 'lines', 'questions', 'title', 'topic', 'voices'])
    expect(sent[1]!.body).toMatchObject({ topic: 'Work', cefrLevel: 'B1' })
  })

  it('POST …/tts: gửi cefrLevel chỉ khi đang đổi cấp', async () => {
    const { sent, repo } = capture()
    const lines = [{ speaker: 'A', en: 'hi', vi: 'chao' }]
    await repo.previewClipAudio('c1', { A: 'Kore' }, lines)
    await repo.previewClipAudio('c1', { A: 'Kore' }, lines, 'B2')
    expect(sent.map((r) => r.path)).toEqual(['/v1/admin/listening/clips/c1/tts', '/v1/admin/listening/clips/c1/tts'])
    expect(Object.keys(sent[0]!.body!)).not.toContain('cefrLevel')
    expect(sent[1]!.body).toMatchObject({ cefrLevel: 'B2' })
  })
})
