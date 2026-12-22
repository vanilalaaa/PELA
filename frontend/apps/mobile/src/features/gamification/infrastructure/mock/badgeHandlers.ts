import { fail, reply, type FakeServer } from '../../../../core/infrastructure/fakeServer';
import { communityModel } from '../../../../core/infrastructure/fakeServer/communityModel';

/**
 * `/badges` và `/profile/featured-badges` của server giả (UC-13, BR-22): 28 huy hiệu (7 nhóm × 4 cấp, theo `V1__init.sql`),
 * tiến độ tính từ sổ sao/streak chung và số bạn; chỉ ghim huy hiệu đã đạt, tối đa 3.
 */
const MAX_DISPLAYED_BADGES = 3;

export function registerBadgeHandlers(server: FakeServer): void {
  const model = communityModel(server);

  server.on('GET /badges', () => reply(200, model.badges()));

  server.on('PUT /profile/featured-badges', (req) => {
    const ids = (req.body as { badgeIds?: unknown } | undefined)?.badgeIds;
    if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) return fail(422, 'VALIDATION_FAILED');
    const unique = [...new Set(ids as string[])];
    if (unique.length > MAX_DISPLAYED_BADGES) return fail(422, 'VALIDATION_FAILED', { details: { max: MAX_DISPLAYED_BADGES } });
    const badges = model.badges();
    const notEarned = unique.filter((id) => !badges.find((b) => b.badgeId === id)?.earnedAt);
    if (notEarned.length > 0) return fail(422, 'BADGE_NOT_EARNED', { details: { badgeIds: notEarned } });
    model.setFeatured(unique);
    model.commit();
    return reply(200, { badgeIds: unique });
  });
}
