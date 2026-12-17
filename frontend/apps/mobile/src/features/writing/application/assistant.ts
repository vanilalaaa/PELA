/** Trạng thái thẻ "Trợ lý tạo đề" ở Hub (UC-24, GAP-11, GAP-85). */
export type AssistantKind = 'idle' | 'generating' | 'error' | 'offline';

/** Dáng Thỏ PELA theo trạng thái (tên dáng như Mascot của core/ui). */
export type AssistantPose = 'guide' | 'analyze' | 'comfort';

/** Câu Thỏ PELA nói: như kind, riêng lúc bình thường mà chưa có chủ đề thì không nhắc tên chủ đề. */
export type AssistantMessage = AssistantKind | 'noTopic';

export interface AssistantView {
  kind: AssistantKind;
  message: AssistantMessage;
  pose: AssistantPose;
  /** Mỗi màn chỉ một mascot: Hub đang có mascot khác (trạng thái rỗng/lỗi) thì thẻ ẩn Thỏ. */
  showMascot: boolean;
  loading: boolean;
  /** Nút tắt (mất mạng, hoặc chưa chọn chủ đề). */
  disabled: boolean;
}

export interface AssistantInput {
  online: boolean;
  generating: boolean;
  /** Lần tạo đề gần nhất lỗi. */
  failed: boolean;
  /** Đã chọn chủ đề. */
  hasTopic: boolean;
  /** Hub đang hiện trạng thái có mascot (rỗng/lỗi). */
  otherMascot: boolean;
}

/** Mất mạng ưu tiên nhất, rồi đang tạo, rồi lỗi; còn lại là bình thường. */
export function assistantView({ online, generating, failed, hasTopic, otherMascot }: AssistantInput): AssistantView {
  const showMascot = !otherMascot;
  if (!online) return { kind: 'offline', message: 'offline', pose: 'comfort', showMascot, loading: false, disabled: true };
  if (generating) return { kind: 'generating', message: 'generating', pose: 'analyze', showMascot, loading: true, disabled: false };
  if (failed) return { kind: 'error', message: 'error', pose: 'comfort', showMascot, loading: false, disabled: !hasTopic };
  const message = hasTopic ? 'idle' : 'noTopic';
  return { kind: 'idle', message, pose: 'guide', showMascot, loading: false, disabled: !hasTopic };
}
