import { ApiRequestError } from '@pela/api-contract'
import { describe, expect, it } from 'vitest'
import { mapImportError, needsReload } from './importErrors'

const e = (status: number, code: string, details?: unknown, retry: number | null = null) => new ApiRequestError(status, code, code, details, retry)

describe('mapImportError', () => {
  it.each([
    [e(422, 'FILE_TOO_LARGE', { maxBytes: 2097152, bytes: 3000000 }), { kind: 'fileTooLarge', maxMb: 2 }],
    [e(413, 'PAYLOAD_TOO_LARGE'), { kind: 'fileTooLarge', maxMb: null }],
    [e(422, 'UNSUPPORTED_FILE_TYPE'), { kind: 'unsupportedType' }],
    [e(415, 'UNSUPPORTED_MEDIA_TYPE'), { kind: 'unsupportedType' }],
    [e(422, 'UNSUPPORTED_IMPORT_KIND'), { kind: 'unsupportedType' }],
    [e(422, 'FILE_EMPTY'), { kind: 'fileEmpty' }],
    [e(409, 'IMPORT_NOT_EDITABLE'), { kind: 'notEditable' }],
    [e(409, 'AUDIO_OUT_OF_DATE', { clipIndexes: [0, 3] }), { kind: 'audioOutOfDate', clipIndexes: [0, 3] }],
    [e(409, 'AUDIO_OUT_OF_DATE'), { kind: 'audioOutOfDate', clipIndexes: [] }],
    [e(422, 'VOICE_REQUIRED', { speaker: 'B' }), { kind: 'voiceRequired', speaker: 'B' }],
    [e(422, 'VOICE_REQUIRED'), { kind: 'voiceRequired', speaker: null }],
    [e(422, 'NO_CLIPS'), { kind: 'noClips' }],
    [e(404, 'IMPORT_JOB_NOT_FOUND'), { kind: 'notFound' }],
    [e(404, 'CLIP_NOT_FOUND'), { kind: 'notFound' }],
    [e(409, 'AUDIO_REGENERATION_REQUIRED', { fingerprint: 'x' }), { kind: 'regenerationRequired' }],
    [e(409, 'CLIP_RETIRED'), { kind: 'clipRetired' }],
    [e(429, 'TOO_MANY_REQUESTS', undefined, 60), { kind: 'rateLimited' }],
    [e(409, 'CONFLICT'), { kind: 'conflict' }],
    [e(403, 'ADMIN_REQUIRED'), { kind: 'forbidden' }],
    [e(503, 'UNAVAILABLE'), { kind: 'server' }],
    [e(503, 'EMBEDDING_UNAVAILABLE'), { kind: 'embeddingUnavailable' }],
    [e(422, 'NO_ITEMS'), { kind: 'noItems' }],
    [e(409, 'IMPORT_PREVIEW_CHANGED'), { kind: 'previewChanged' }],
    [e(422, 'VALIDATION_FAILED', [{ field: 'wordRange', code: 'WORD_RANGE_INVERTED' }]), { kind: 'itemInvalid', issues: [{ itemIndex: 0, field: 'wordRange', code: 'WORD_RANGE_INVERTED', message: undefined }] }],
    [e(409, 'IMPORT_SOURCE_DELETED'), { kind: 'sourceDeleted' }],
    [e(409, 'IMPORT_NOT_REPROCESSABLE', { status: 'saved' }), { kind: 'notReprocessable' }],
    [e(409, 'IMPORT_NOT_CANCELLABLE'), { kind: 'notCancellable' }],
    [e(404, 'IMPORT_NOT_FOUND'), { kind: 'notFound' }],
    [e(404, 'QUESTION_NOT_FOUND'), { kind: 'notFound' }],
    [e(409, 'QUESTION_RETIRED'), { kind: 'itemRetired' }],
    [e(409, 'EDIT_LISTENING_VIA_CLIP'), { kind: 'editViaClip' }],
    [e(409, 'CLIP_MOVED'), { kind: 'clipMoved' }],
    [e(422, 'VALIDATION_FAILED', [{ field: 'objectPath', code: 'OBJECT_PATH_INVALID' }]), { kind: 'objectPathInvalid' }],
    [e(422, 'VALIDATION_FAILED', [{ itemIndex: 1, field: 'wordRange', code: 'WORD_RANGE_INVERTED' }]), { kind: 'itemInvalid', issues: [{ itemIndex: 1, field: 'wordRange', code: 'WORD_RANGE_INVERTED', message: undefined }] }],
    [e(422, 'WRITING_ITEM_INVALID', { issues: [{ itemIndex: 2, field: 'topic', code: 'TOPIC_UNKNOWN' }, { itemIndex: 'x', code: 'BAD' }, { itemIndex: 0, field: 'lạ', code: 'TEXT_REQUIRED' }] }), { kind: 'itemInvalid', issues: [{ itemIndex: 2, field: 'topic', code: 'TOPIC_UNKNOWN', message: undefined }, { itemIndex: 0, field: 'text', code: 'TEXT_REQUIRED', message: undefined }] }],
    [e(500, 'INTERNAL_ERROR'), { kind: 'server' }],
    [e(0, 'NETWORK_ERROR'), { kind: 'network' }],
    [e(400, 'BAD_REQUEST'), { kind: 'unknown' }],
    [new Error('x'), { kind: 'unknown' }],
  ])('%#', (error, expected) => expect(mapImportError(error)).toEqual(expected))

  it('lỗi kèm danh sách issues: giữ clipIndex, row, column, code, message; bỏ phần tử sai khuôn', () => {
    const out = mapImportError(e(422, 'IMPORT_HAS_ERRORS', { issues: [{ clipIndex: 1, row: 5, column: 'answer', code: 'ANSWER_INVALID', message: 'm' }, { nope: true }, 3, { code: 'X' }] }))
    expect(out).toEqual({
      kind: 'hasErrors',
      issues: [
        { clipIndex: 1, row: 5, column: 'answer', code: 'ANSWER_INVALID', message: 'm' },
        { clipIndex: null, row: null, column: null, code: 'X', message: undefined },
      ],
    })
    expect(mapImportError(e(422, 'LISTENING_CLIP_INVALID', {}))).toEqual({ kind: 'clipInvalid', issues: [] })
  })

  it('needsReload: dữ liệu đã đổi hoặc không còn tồn tại', () => {
    expect(needsReload({ kind: 'conflict' })).toBe(true)
    expect(needsReload({ kind: 'notEditable' })).toBe(true)
    expect(needsReload({ kind: 'notFound' })).toBe(true)
    expect(needsReload({ kind: 'network' })).toBe(false)
  })
})
