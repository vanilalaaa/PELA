import type { WritingJob } from './writingTypes'

/** Mã lỗi cả tệp có câu riêng (openapi `WritingImportJob.error` khi `failed`). */
const FAILED_CODES = ['EXTRACTION_FAILED', 'EXTRACTION_BLOCKED', 'UNSUPPORTED_FILE_TYPE', 'NO_PROMPTS'] as const
/** Mã chờ dịch vụ AI khi job còn `queued`/`processing`: job tự chạy lại, Admin chỉ cần biết phải chờ bao lâu. */
const WAITING_CODES = ['AI_QUOTA_EXHAUSTED', 'AI_RATE_LIMITED'] as const

/** Khóa câu giải thích job lỗi; mã lạ dùng câu chung. */
export function writingJobFailedKey(error: string | null): string {
  const code = (FAILED_CODES as readonly string[]).includes(error ?? '') ? error : 'default'
  return `writing.job.failedCode.${code}`
}

/** Khóa câu "đang chờ AI" khi job chưa xong vì hết hạn mức (chờ tới hôm sau) hoặc AI quá tải (chờ ít phút); null nếu không chờ AI. */
export function writingJobWaitingKey(job: Pick<WritingJob, 'status' | 'error'>): string | null {
  if (job.status !== 'queued' && job.status !== 'processing') return null
  return (WAITING_CODES as readonly string[]).includes(job.error ?? '') ? `writing.job.waitingAi.${job.error}` : null
}
