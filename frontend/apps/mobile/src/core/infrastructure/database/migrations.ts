import { addColumns, schemaMigrations } from '@nozbe/watermelondb/Schema/migrations';

/**
 * Migration của database local. Khi đổi `schema.ts`: tăng `schema.version` lên N và thêm
 * `{ toVersion: N, steps: [...] }` vào đầu mảng (mới nhất trước), để máy đã cài bản cũ nâng
 * cấp mà không mất dữ liệu chưa đồng bộ trong outbox.
 */
export const migrations = schemaMigrations({
  migrations: [
    {
      // U6 Writing: tiêu đề (không bắt buộc) của bài viết tự do, lưu cùng nháp (API-56).
      toVersion: 3,
      steps: [addColumns({ table: 'writing_draft', columns: [{ name: 'title', type: 'string', isOptional: true }] })],
    },
    {
      // U6 Writing: nháp giữ submissionId (nộp lại sau 429, BR-29) và đề đã chọn.
      toVersion: 2,
      steps: [
        addColumns({
          table: 'writing_draft',
          columns: [
            { name: 'submission_id', type: 'string', isOptional: true },
            { name: 'prompt_json', type: 'string', isOptional: true },
          ],
        }),
      ],
    },
  ],
});
