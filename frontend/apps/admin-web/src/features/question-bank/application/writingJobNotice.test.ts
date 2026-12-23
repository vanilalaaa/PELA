import { describe, expect, it } from 'vitest'
import { writingJobFailedKey, writingJobWaitingKey } from './writingJobNotice'

describe('writingJobFailedKey', () => {
  it.each([
    ['EXTRACTION_FAILED', 'writing.job.failedCode.EXTRACTION_FAILED'],
    ['EXTRACTION_BLOCKED', 'writing.job.failedCode.EXTRACTION_BLOCKED'],
    ['UNSUPPORTED_FILE_TYPE', 'writing.job.failedCode.UNSUPPORTED_FILE_TYPE'],
    ['NO_PROMPTS', 'writing.job.failedCode.NO_PROMPTS'],
    ['SOMETHING_NEW', 'writing.job.failedCode.default'],
    [null, 'writing.job.failedCode.default'],
  ])('%s → %s', (code, key) => expect(writingJobFailedKey(code)).toBe(key))
})

describe('writingJobWaitingKey', () => {
  it('job chờ AI: câu theo mã', () => {
    expect(writingJobWaitingKey({ status: 'queued', error: 'AI_QUOTA_EXHAUSTED' })).toBe('writing.job.waitingAi.AI_QUOTA_EXHAUSTED')
    expect(writingJobWaitingKey({ status: 'processing', error: 'AI_RATE_LIMITED' })).toBe('writing.job.waitingAi.AI_RATE_LIMITED')
  })
  it('không chờ AI hoặc job đã xong: null', () => {
    expect(writingJobWaitingKey({ status: 'queued', error: null })).toBeNull()
    expect(writingJobWaitingKey({ status: 'failed', error: 'AI_QUOTA_EXHAUSTED' })).toBeNull()
    expect(writingJobWaitingKey({ status: 'queued', error: 'EXTRACTION_FAILED' })).toBeNull()
  })
})
