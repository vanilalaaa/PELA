import { describe, expect, it } from 'vitest';
import { createFakeServer } from '../../../core/infrastructure/fakeServer';
import { createApiClient } from '../../../core/infrastructure/http/createApiClient';
import { createMemoryTokenStore } from '../../../core/infrastructure/http/tokenStore';
import { createApiProfileRepository } from '../../profile/infrastructure/ApiProfileRepository';
import { testUploadFile } from '../../profile/infrastructure/testUploadFile';
import { registerProfileHandlers } from '../../profile/infrastructure/mock/profileHandlers';
import { createApiSocialRepository } from './ApiSocialRepository';
import { SOCIAL_SCENARIOS, registerSocialHandlers } from './mock/socialHandlers';

const U = (n: number) => `de5e0000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const NOW = Date.parse('2026-12-18T03:00:00Z');

async function setup() {
  const server = createFakeServer({ now: () => NOW });
  registerProfileHandlers(server, { learnerLevel: async () => 'A2' });
  registerSocialHandlers(server);
  const tokenStore = createMemoryTokenStore();
  const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
  await tokenStore.set(server.sessions.issue(U(1)));
  return { server, social: createApiSocialRepository(client), profile: createApiProfileRepository(client, testUploadFile) };
}

describe('ApiSocialRepository (server giả, seed)', () => {
  it('bạn bè theo seed: 2, 3, 7; lời mời đến từ 4; chưa có lời mời đi', async () => {
    const { social } = await setup();
    expect((await social.listFriends()).map((f) => f.fullName)).toEqual(['Bao Demo', 'Chi Demo', 'Hoa Demo']);
    const r = await social.listRequests();
    expect(r.incoming.map((x) => x.user.userId)).toEqual([U(4)]);
    expect(r.outgoing).toEqual([]);
  });

  it('tìm không dấu; loại mình, người đình chỉ (8); bậc là CefrLevel', async () => {
    const { social } = await setup();
    expect((await social.searchUsers('DEMO')).map((u) => u.userId)).not.toContain(U(1));
    expect((await social.searchUsers('demo')).map((u) => u.userId)).not.toContain(U(8));
    const r = await social.searchUsers('@demo_dung');
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ cefrLevel: 'A1', relation: 'incoming', requestId: expect.any(String) });
    await expect(social.searchUsers('d')).rejects.toMatchObject({ status: 422 });
  });

  it('gửi lời mời → outgoing; hủy bằng respond cancel; người đã mời mình thì thành bạn', async () => {
    const { social } = await setup();
    const sent = await social.sendRequest(U(6));
    expect(sent.relation).toBe('outgoing');
    await expect(social.sendRequest(U(6))).rejects.toMatchObject({ status: 409, code: 'REQUEST_PENDING' });
    await social.cancelRequest(sent.requestId!);
    expect((await social.listRequests()).outgoing).toEqual([]);
    expect((await social.sendRequest(U(4))).relation).toBe('friend');
    expect(await social.listFriends()).toHaveLength(4);
  });

  it('K12: người nhận không hủy được, người gửi không chấp nhận được', async () => {
    const { social } = await setup();
    const incoming = (await social.listRequests()).incoming[0]!;
    await expect(social.cancelRequest(incoming.requestId)).rejects.toMatchObject({ status: 403, code: 'REQUEST_ACTION_NOT_ALLOWED' });
    await social.respondRequest(incoming.requestId, true);
    expect((await social.listFriends()).map((f) => f.userId)).toContain(U(4));
    await expect(social.respondRequest(incoming.requestId, true)).rejects.toMatchObject({ status: 404 });
  });

  it('chặn: xóa bạn, ẩn hai chiều (hồ sơ 404, tìm không thấy); bỏ chặn không khôi phục bạn; K13 luôn 204', async () => {
    const { social } = await setup();
    await social.block(U(2));
    expect((await social.listFriends()).map((f) => f.userId)).not.toContain(U(2));
    expect((await social.listBlocked()).map((b) => b.userId)).toEqual([U(2)]);
    await expect(social.getPublicProfile(U(2))).rejects.toMatchObject({ status: 404 });
    expect((await social.searchUsers('bao')).map((u) => u.userId)).not.toContain(U(2));
    await social.unblock(U(2));
    expect((await social.listFriends()).map((f) => f.userId)).not.toContain(U(2));
    await social.block('de5e0000-0000-4000-8000-0000000000ff');
    await social.removeFriend(U(3));
  });

  it('hồ sơ công khai UC-04 A1: tên, bậc, streak, huy hiệu nổi bật; không có sao và số bạn', async () => {
    const { social } = await setup();
    const p = await social.getPublicProfile(U(7));
    expect(p).toMatchObject({ fullName: 'Hoa Demo', cefrLevel: 'A2', currentStreak: 9, relation: 'friend' });
    expect(p.displayedBadges.length).toBeGreaterThan(0);
    expect(p).not.toHaveProperty('starTotal');
    expect(p).not.toHaveProperty('friendCount');
    await expect(social.getPublicProfile(U(8))).rejects.toMatchObject({ status: 404 });
  });

  it('báo cáo: gửi lại cùng reportId là 200; id khác cho cùng người → 409 REPORT_ALREADY_OPEN; other cần ghi chú', async () => {
    const { social } = await setup();
    const input = { reportId: 'c0000000-0000-4000-8000-000000000001', targetId: U(5), reason: 'spam' as const, note: null };
    await social.report(input);
    await social.report(input);
    await expect(social.report({ ...input, reportId: 'c0000000-0000-4000-8000-000000000002' })).rejects.toMatchObject({ status: 409, code: 'REPORT_ALREADY_OPEN' });
    await expect(social.report({ ...input, reportId: 'c0000000-0000-4000-8000-000000000003', targetId: U(6), reason: 'other' })).rejects.toMatchObject({ status: 422 });
  });

  it('kịch bản social.reportOpen và social.requestPending', async () => {
    const { social, server } = await setup();
    server.setScenario(SOCIAL_SCENARIOS.reportOpen, true);
    await expect(social.report({ reportId: 'c0000000-0000-4000-8000-000000000009', targetId: U(6), reason: 'spam', note: null })).rejects.toMatchObject({ code: 'REPORT_ALREADY_OPEN' });
    server.setScenario(SOCIAL_SCENARIOS.requestPending, true);
    await expect(social.sendRequest(U(6))).rejects.toMatchObject({ code: 'REQUEST_PENDING' });
  });

  it('số bạn và lời mời chờ ở Hồ sơ khớp danh sách (một nguồn)', async () => {
    const { social, profile } = await setup();
    await social.block(U(3));
    const p = await profile.getProfile();
    expect(p.friendCount).toBe((await social.listFriends()).length);
    expect(p.pendingRequestCount).toBe((await social.listRequests()).incoming.length);
  });
});
