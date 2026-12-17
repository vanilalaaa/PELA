import type {
  FriendRequests,
  PublicProfile,
  ReportUserInput,
  SendRequestResult,
  UserCard,
} from './types';

/**
 * API-14 (docs/api-requests.md). Lỗi theo khuôn chung: 404 NOT_FOUND (người dùng không tồn tại hoặc đã chặn nhau),
 * 409 REQUEST_PENDING / REPORT_ALREADY_OPEN, 422 VALIDATION_FAILED.
 */
export interface SocialRepository {
  listFriends(): Promise<UserCard[]>;
  listRequests(): Promise<FriendRequests>;
  /** Theo tên hoặc username, không phân biệt dấu; loại chính mình, tài khoản đình chỉ/chờ xoá và người đã chặn nhau. */
  searchUsers(query: string): Promise<UserCard[]>;
  getPublicProfile(userId: string): Promise<PublicProfile>;
  sendRequest(userId: string): Promise<SendRequestResult>;
  /** Từ chối là im lặng với người gửi (Friend.Respond.Reject). */
  respondRequest(requestId: string, accept: boolean): Promise<void>;
  cancelRequest(requestId: string): Promise<void>;
  /** Hủy kết bạn, im lặng với người kia (Friend.Remove.Unfriend). */
  removeFriend(userId: string): Promise<void>;
  listBlocked(): Promise<UserCard[]>;
  /** Xóa kết bạn và lời mời hai phía, ẩn hai phía (BR-31). */
  block(userId: string): Promise<void>;
  /** Không khôi phục kết bạn trước đó. */
  unblock(userId: string): Promise<void>;
  report(input: ReportUserInput): Promise<void>;
}
