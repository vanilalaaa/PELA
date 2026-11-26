import { describe, expect, it } from 'vitest';
import roadmapFixture from '@pela/fixtures/mock/roadmap.json';
import { topicView } from '../application/roadmapUseCases';
import type { Roadmap } from '../application/types';
import { lessonPathLayout } from './lessonPathLayout';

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
