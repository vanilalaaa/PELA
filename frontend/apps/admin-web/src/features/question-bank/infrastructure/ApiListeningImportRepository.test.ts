// @vitest-environment node
import { createPelaClient } from '@pela/api-contract'
import { describe, expect, it } from 'vitest'
import { createApiListeningImportRepository } from './ApiListeningImportRepository'

/** Bắt body của yêu cầu để kiểm đúng những gì client gửi lên (PATCH clip đã lưu chưa nhận topic/cefrLevel: API-40). */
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
  it('PATCH /admin/listening/clips/{id}: chỉ gửi trường openapi nhận, không có topic hoặc cefrLevel', async () => {
    const { sent, repo } = capture()
    await repo.updateClip('c1', {
      title: 'Mới',
      voices: { A: 'Kore' },
      lines: [{ row: null, speaker: 'A', en: 'hi', vi: 'chao' }],
      questions: [{ questionId: 'q1', text: 'Q?', options: ['a', 'b', 'c', 'd'], answer: 'A', explanation: 'x', evidenceLine: 0 }],
      audioToken: 'tok',
    })
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ method: 'PATCH', path: '/v1/admin/listening/clips/c1' })
    const keys = Object.keys(sent[0]!.body!)
    expect(keys.sort()).toEqual(['audioToken', 'lines', 'questions', 'title', 'voices'])
    expect(keys).not.toContain('topic')
    expect(keys).not.toContain('cefrLevel')
  })
})
