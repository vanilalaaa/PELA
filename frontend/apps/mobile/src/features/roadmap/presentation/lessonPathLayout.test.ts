import { describe, expect, it } from 'vitest';
import roadmapFixture from '@pela/fixtures/mock/roadmap.json';
import { topicView } from '../application/roadmapUseCases';
import type { Roadmap } from '../application/types';
import { CARD_WIDTH, lessonPathLayout, popoverLayout, popoverStacked } from './lessonPathLayout';

const road = roadmapFixture as Roadmap;

describe('lessonPathLayout (Figma 17 Roadmap, khung 350)', () => {
  it('Topic 2 (chẵn): uốn sang trái đúng toạ độ Figma, khiên dưới bài cuối, cao 632', () => {
    const l = lessonPathLayout(topicView(road.topics[1]!), 350);
    expect(l.nodes.map((p) => p.x)).toEqual([175, 111, 79, 111, 175]);
    expect(l.nodes.map((p) => p.y)).toEqual([42, 142, 242, 342, 442]);
    expect(l.final).toEqual({ x: 175, y: 542 });
    expect(l.height).toBe(632);
    // Đường đã đi tới bài tiếp theo (bài 3), như Figma: M175 42 C175 92 111 92 111 142 C111 192 79 192 79 242.
    expect(l.donePath).toBe('M175 42 C175 92 111 92 111 142 C111 192 79 192 79 242');
    expect(l.guide).toEqual({ x: 129, y: 204 });
  });

  it('Topic lẻ uốn sang phải; học xong thì đường xanh tới khiên; Topic khoá không có đường xanh', () => {
    const done = lessonPathLayout(topicView(road.topics[0]!), 350);
    expect(done.nodes[2]!.x).toBe(271);
    expect(done.donePath?.endsWith('175 542')).toBe(true);
    expect(done.guide).toBeNull();
    const locked = lessonPathLayout(topicView(road.topics[2]!), 350);
    expect(locked.donePath).toBeNull();
  });

  it('co độ lệch theo chiều rộng', () => {
    const l = lessonPathLayout(topicView(road.topics[1]!), 175);
    expect(l.nodes[2]!.x).toBe(87.5 - 48);
  });
});

describe('popoverLayout', () => {
  it('node lệch trái: thẻ bên phải, Thỏ dưới thẻ khi bên trái không đủ chỗ', () => {
    const { card, guide } = popoverLayout({ x: 79, y: 242 }, 350, 120);
    expect(card).toEqual({ x: 125, y: 182, width: CARD_WIDTH });
    expect(guide.y).toBe(182 + 120 + 4);
  });
  it('node lệch phải: thẻ bên trái, không tràn khung', () => {
    const { card } = popoverLayout({ x: 271, y: 242 }, 350, 100);
    expect(card.x + card.width).toBeLessThanOrEqual(271 - 46);
    expect(card.x).toBeGreaterThanOrEqual(0);
  });
  it('node giữa có chỗ: Thỏ đứng phía còn lại', () => {
    const { card, guide } = popoverLayout({ x: 175, y: 42 }, 350, 100);
    expect(card).toMatchObject({ x: 221, width: 129 });
    expect(guide.x).toBe(175 - 46 - 76);
  });
});

describe('popoverLayout chữ lớn', () => {
  it('thẻ nằm dưới node, rộng hết đường đi; Thỏ dưới thẻ', () => {
    const { card, guide } = popoverLayout({ x: 175, y: 242 }, 320, 150, true);
    expect(card).toEqual({ x: 0, y: 288, width: 320 });
    expect(guide.y).toBe(288 + 150 + 4);
  });
});

describe('popoverStacked', () => {
  it('thẻ Final Test luôn nằm dưới khiên; thẻ bài học chỉ xuống dưới khi chữ lớn', () => {
    expect(popoverStacked('final', 1)).toBe(true);
    expect(popoverStacked('lesson', 1)).toBe(false);
    expect(popoverStacked('lesson', 1.3)).toBe(true);
  });
});
