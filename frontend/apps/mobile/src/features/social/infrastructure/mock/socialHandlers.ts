import { fail, noContent, reply, type FakeServer } from '../../../../core/infrastructure/fakeServer';
import { SELF_USER_ID, communityModel, type DirectoryUser } from '../../../../core/infrastructure/fakeServer/communityModel';
import { matchesQuery } from '../../application/socialRules';
import community from '@pela/fixtures/mock/community.json';

/**
 * Bạn bè, hồ sơ công khai, chặn, báo cáo của server giả (UC-05, UC-26) trên mô hình cộng đồng dùng chung với Hồ sơ, Huy hiệu và
 * Xếp hạng: một người chỉ có một quan hệ, chặn thì ẩn hai chiều (BR-31, SAF-2). Quy tắc theo openapi, gồm K12 (chỉ người gửi hủy),
 * K13 (chặn luôn 204), K14 (một báo cáo mở mỗi người).
 */

export const SOCIAL_SCENARIOS = { reportOpen: 'social.reportOpen', requestPending: 'social.requestPending' } as const;
export const SOCIAL_SCENARIO_DESCRIPTIONS: Record<string, string> = {
  [SOCIAL_SCENARIOS.reportOpen]: 'Bạn bè: người này đã có báo cáo đang mở (409 REPORT_ALREADY_OPEN)',
  [SOCIAL_SCENARIOS.requestPending]: 'Bạn bè: lời mời đã gửi trước đó (409 REQUEST_PENDING)',
};

const SEARCH_MAX_RESULTS = 20;
const SEARCH_MIN_CHARS = 2;
const REASONS: readonly string[] = community.reportReasons.map((r) => r.code);

export function registerSocialHandlers(server: FakeServer): void {
  const model = communityModel(server);
  for (const [id, description] of Object.entries(SOCIAL_SCENARIO_DESCRIPTIONS)) server.defineScenario({ id, description });

  const card = (u: DirectoryUser) => {
    const rel = model.relation(u.userId);
    return { userId: u.userId, fullName: u.fullName, username: u.username, avatarUrl: null, cefrLevel: u.cefrLevel, relation: rel.relation, requestId: rel.requestId };
  };
  const byName = (a: { fullName: string }, b: { fullName: string }) => a.fullName.localeCompare(b.fullName, 'vi');

  server.on('GET /friends', () => reply(200, { items: model.friendIds().map((id) => card(model.user(id)!)).sort(byName) }));

  server.on('GET /friends/requests', () => {
    const item = (r: { requestId: string; createdAt: string }, otherId: string) => ({ requestId: r.requestId, user: card(model.user(otherId)!), createdAt: r.createdAt });
    return reply(200, {
      incoming: model.incoming().map((r) => item(r, r.fromUserId)),
      outgoing: model.outgoing().map((r) => item(r, r.toUserId)),
    });
  });

  server.on('GET /friends/search', (req) => {
    const q = (req.query.get('q') ?? '').trim();
    if (q.replace(/^@/, '').length < SEARCH_MIN_CHARS) return fail(422, 'VALIDATION_FAILED', { details: [{ field: 'q', code: 'TOO_SHORT' }] });
    const items = model.users.filter((u) => model.visible(u.userId) && matchesQuery(u, q)).map(card).sort(byName).slice(0, SEARCH_MAX_RESULTS);
    return reply(200, { items });
  });

  server.on('GET /profile/{userId}', (req) => {
    const id = req.params.userId!;
    const u = model.user(id);
    if (!u || (id !== SELF_USER_ID && !model.visible(id))) return fail(404, 'USER_NOT_FOUND');
    const rel = model.relation(id);
    return reply(200, {
      userId: u.userId,
      fullName: id === SELF_USER_ID ? model.selfName() : u.fullName,
      username: id === SELF_USER_ID ? model.selfUsername() : u.username,
      avatarUrl: id === SELF_USER_ID ? model.self().avatarUrl : null,
      cefrLevel: u.cefrLevel,
      currentStreak: id === SELF_USER_ID ? model.stats.totals(SELF_USER_ID).currentStreak : u.currentStreak,
      featuredBadges: model.featuredOf(id),
      relation: rel.relation,
      requestId: rel.requestId,
    });
  });

  server.on('POST /friends/requests', (req) => {
    const userId = (req.body as { userId?: string } | undefined)?.userId;
    if (!userId) return fail(422, 'VALIDATION_FAILED');
    if (userId === SELF_USER_ID) return fail(422, 'CANNOT_FRIEND_SELF');
    if (!model.visible(userId)) return fail(404, 'USER_NOT_FOUND');
    if (server.isScenario(SOCIAL_SCENARIOS.requestPending)) return fail(409, 'REQUEST_PENDING');
    const rel = model.relation(userId);
    if (rel.relation === 'friend') return fail(409, 'ALREADY_FRIENDS');
    if (rel.relation === 'outgoing') return fail(409, 'REQUEST_PENDING');
    // Người kia đã mời mình thì coi là chấp nhận, không tạo lời mời thứ hai.
    if (rel.relation === 'incoming') {
      model.dropRequest(rel.requestId!);
      model.addFriend(userId);
      model.commit();
      return reply(200, { userId, relation: 'friend', requestId: null });
    }
    const rec = model.addRequest(userId);
    model.commit();
    return reply(200, { userId, relation: 'outgoing', requestId: rec.requestId });
  });

  server.on('POST /friends/requests/{requestId}/respond', (req) => {
    const action = (req.body as { action?: string } | undefined)?.action;
    if (action !== 'accept' && action !== 'reject' && action !== 'cancel') return fail(422, 'VALIDATION_FAILED');
    const requestId = req.params.requestId!;
    const rec = [...model.incoming(), ...model.outgoing()].find((r) => r.requestId === requestId);
    if (!rec) return fail(404, 'REQUEST_NOT_FOUND');
    const mine = rec.fromUserId === SELF_USER_ID;
    // K12: chỉ người nhận được accept/reject, chỉ người gửi được cancel.
    if (mine !== (action === 'cancel')) return fail(403, 'REQUEST_ACTION_NOT_ALLOWED');
    const otherId = mine ? rec.toUserId : rec.fromUserId;
    model.dropRequest(requestId);
    if (action === 'accept') model.addFriend(otherId);
    model.commit();
    return reply(200, { userId: otherId, relation: action === 'accept' ? 'friend' : 'none', requestId: null });
  });

  server.on('DELETE /friends/{userId}', (req) => {
    model.removeFriend(req.params.userId!);
    model.commit();
    return noContent(204);
  });

  server.on('GET /users/blocked', () =>
    reply(200, {
      items: model
        .blockedByMe()
        .map((b) => ({ ...b, user: model.user(b.userId) }))
        .filter((b) => b.user)
        .map((b) => ({ userId: b.userId, fullName: b.user!.fullName, username: b.user!.username, avatarUrl: null, blockedAt: b.blockedAt })),
    }),
  );

  server.on('POST /users/{userId}/block', (req) => {
    const id = req.params.userId!;
    if (id === SELF_USER_ID) return fail(422, 'CANNOT_BLOCK_SELF');
    // K13: luôn 204 kể cả id không tồn tại, để không lộ quan hệ chặn.
    model.block(id);
    model.commit();
    return noContent(204);
  });

  server.on('DELETE /users/{userId}/block', (req) => {
    model.unblock(req.params.userId!);
    model.commit();
    return noContent(204);
  });

  server.on('GET /reports/reasons', () => reply(200, { items: community.reportReasons }));

  server.on('POST /reports', (req) => {
    const body = (req.body ?? {}) as { reportId?: string; userId?: string; reason?: string; note?: string | null };
    if (!body.reportId || !body.userId || !body.reason || !REASONS.includes(body.reason)) return fail(422, 'VALIDATION_FAILED', { details: [{ field: 'reason', code: 'INVALID' }] });
    const note = body.note?.trim() || null;
    if (body.reason === 'other' && !note) return fail(422, 'VALIDATION_FAILED', { details: [{ field: 'note', code: 'REQUIRED' }] });
    if (note && note.length > 200) return fail(422, 'VALIDATION_FAILED', { details: [{ field: 'note', code: 'TOO_LONG' }] });
    if (body.userId === SELF_USER_ID) return fail(422, 'CANNOT_REPORT_SELF');
    if (!model.user(body.userId)) return fail(404, 'USER_NOT_FOUND');
    const existing = model.reportById(body.reportId);
    // Gửi lại cùng reportId trả lại báo cáo cũ (200).
    if (existing) return reply(200, { reportId: existing.reportId, status: 'open', createdAt: existing.createdAt });
    if (server.isScenario(SOCIAL_SCENARIOS.reportOpen) || model.hasOpenReport(body.userId)) return fail(409, 'REPORT_ALREADY_OPEN');
    const createdAt = new Date(server.now()).toISOString();
    model.report({ reportId: body.reportId, targetId: body.userId, reason: body.reason, note, createdAt });
    model.commit();
    return reply(200, { reportId: body.reportId, status: 'open', createdAt });
  });
}
