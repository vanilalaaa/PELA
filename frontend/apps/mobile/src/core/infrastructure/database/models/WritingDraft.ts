import { Model } from '@nozbe/watermelondb';
import { date, field } from '@nozbe/watermelondb/decorators';

/**
 * Bảng LOCAL-ONLY (chưa có ở Supabase) — nháp bài Writing, lưu và mở lại kể cả offline (Writing.Draft.Save).
 * Bảng 6.8 có nháp trên server (API-4) nhưng openapi chưa có; khi có thì map lại, không tự thêm bảng ở Supabase.
 *
 * `status`: `draft` = đang viết; `quota_held` = hết lượt chấm (429), nộp lại cùng `submission_id` ngày sau (BR-29);
 * `submitted` = bản chụp bài đã nộp, chờ kết quả chấm để tạo lại nháp nếu chấm hỏng (GAP-10).
 */
export class WritingDraft extends Model {
  static table = 'writing_draft';

  @field('user_id') userId!: string;
  @field('prompt_id') promptId!: string | null;
  @field('topic') topic!: string | null;
  @field('cefr_level') cefrLevel!: string | null;
  @field('content') content!: string;
  @field('word_count') wordCount!: number;
  @field('status') status!: 'draft' | 'quota_held' | 'submitted';
  @field('submission_id') submissionId!: string | null;
  @field('prompt_json') promptJson!: string | null;
  @field('title') title!: string | null;
  @date('created_at') createdAt!: Date;
  @date('updated_at') updatedAt!: Date;
}
