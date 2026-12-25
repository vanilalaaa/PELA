/** Trạng thái thẻ "Trợ lý tạo đề" ở Hub (UC-24, GAP-11, GAP-85). */
export type AssistantKind = 'idle' | 'generating' | 'error' | 'offline';

/** Dáng Thỏ PELA theo trạng thái (tên dáng như Mascot của core/ui). */
export type AssistantPose = 'guide' | 'analyze' | 'comfort';

/**
 * Câu Thỏ PELA nói: như kind, riêng lúc bình thường mà chưa có chủ đề thì không nhắc tên chủ đề; lỗi 404 NO_PROMPT_AVAILABLE
 * (AI không tạo được đề và kho cũng không có đề cho chủ đề + trình độ) có câu riêng.
 */
export type AssistantMessage = AssistantKind | 'noTopic' | 'noPrompt';

/** Lỗi của lần tạo đề gần nhất. */
export type GenerateFailure = 'error' | 'noPrompt';

/** 404 NO_PROMPT_AVAILABLE có câu riêng; lỗi khác dùng câu chung. */
export const generateFailure = (e: unknown): GenerateFailure =>
  (e as { code?: unknown } | null)?.code === 'NO_PROMPT_AVAILABLE' ? 'noPrompt' : 'error';

/**
 * Lỗi tạo đề chỉ áp cho chủ đề vừa yêu cầu: người học đã đổi chủ đề trong lúc chờ thì bỏ (null), để câu noPrompt
 * không nêu tên chủ đề chưa hề được thử.
 */
export const failureForTopic = (requested: string, current: string | null, e: unknown): GenerateFailure | null =>
  requested === current ? generateFailure(e) : null;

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
  /** Lỗi của lần tạo đề gần nhất; false = không lỗi. */
  failed: false | GenerateFailure;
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
  if (failed) return { kind: 'error', message: failed, pose: 'comfort', showMascot, loading: false, disabled: !hasTopic };
  const message = hasTopic ? 'idle' : 'noTopic';
  return { kind: 'idle', message, pose: 'guide', showMascot, loading: false, disabled: !hasTopic };
}
