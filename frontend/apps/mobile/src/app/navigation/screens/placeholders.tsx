/**
 * Màn tạm cho mọi route chưa dựng (P3 thay bằng màn thật trong features/<f>/presentation).
 * Nút trong mỗi màn đi theo sơ đồ luồng ở docs/ui/flow-review.md để thử điều hướng.
 */
import { placeholderScreen } from '../PlaceholderScreen';

// ---- MainTabs (16 Home, 17 Roadmap đã có màn thật ở features/home, features/roadmap)
// ---- Root: phiên học (18–24 Lesson, 25–26c Final Test đã có màn thật ở features/lesson, features/finalTest)
// 39 Writing Hub, 40 Soạn bài, 40b Đang chấm, 41 Kết quả, Lịch sử (FLOW-20) đã có màn thật ở features/writing.

// ---- Root: hồ sơ, xã hội
export const ProgressReportScreen = placeholderScreen({ title: 'ProgressReport', figma: 'FLOW-19 · PELA-RPT-1' });

// ---- Root: cài đặt
