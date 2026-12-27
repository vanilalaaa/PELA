import type { PelaClient } from '@pela/api-contract';
import { call, unwrap } from '../../../core/infrastructure/http';
import type { SocialRepository } from '../application/SocialRepository';
import { toBlockedCard, toFriendRequest, toPublicProfile, toUserCard } from './socialMappers';

/**
 * Bạn bè, chặn, báo cáo (UC-05, UC-26) qua openapi. Hủy lời mời = `respond` với `action: cancel` (chỉ người gửi, K12).
 * Chặn, bỏ chặn, hủy kết bạn luôn 204 kể cả id không tồn tại (K13).
 */
export function createApiSocialRepository(client: PelaClient): SocialRepository {
  return {
    listFriends: () => call(async () => unwrap(await client.GET('/friends')).items.map(toUserCard)),
    listRequests: () =>
      call(async () => {
        const r = unwrap(await client.GET('/friends/requests'));
        return { incoming: r.incoming.map(toFriendRequest), outgoing: r.outgoing.map(toFriendRequest) };
      }),
    searchUsers: (query) => call(async () => unwrap(await client.GET('/friends/search', { params: { query: { q: query } } })).items.map(toUserCard)),
    getPublicProfile: (userId) => call(async () => toPublicProfile(unwrap(await client.GET('/profile/{userId}', { params: { path: { userId } } })))),
    sendRequest: (userId) =>
      call(async () => {
        const r = unwrap(await client.POST('/friends/requests', { body: { userId } }));
        return { relation: r.relation === 'friend' ? 'friend' : 'outgoing', requestId: r.requestId ?? null };
      }),
    respondRequest: (requestId, accept) =>
      call(async () => void unwrap(await client.POST('/friends/requests/{requestId}/respond', { params: { path: { requestId } }, body: { action: accept ? 'accept' : 'reject' } }))),
    cancelRequest: (requestId) =>
      call(async () => void unwrap(await client.POST('/friends/requests/{requestId}/respond', { params: { path: { requestId } }, body: { action: 'cancel' } }))),
    removeFriend: (userId) => call(async () => void unwrap(await client.DELETE('/friends/{userId}', { params: { path: { userId } } }))),
    listBlocked: () => call(async () => unwrap(await client.GET('/users/blocked')).items.map(toBlockedCard)),
    block: (userId) => call(async () => void unwrap(await client.POST('/users/{userId}/block', { params: { path: { userId } } }))),
    unblock: (userId) => call(async () => void unwrap(await client.DELETE('/users/{userId}/block', { params: { path: { userId } } }))),
    report: (input) =>
      call(
        async () =>
          void unwrap(await client.POST('/reports', { body: { reportId: input.reportId, userId: input.targetId, reason: input.reason, note: input.note ?? undefined } })),
      ),
  };
}
