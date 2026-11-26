import type { TopicView } from '../application/roadmapUseCases';

/** Khung chạm/hiển thị của một node (Figma: 84). */
export const NODE_BOX = 84;

/** Toạ độ theo Figma 17 Roadmap (khung 350): bước dọc 100, tâm node đầu ở y 42, lệch ngang 0/64/96. */
const FIGMA_WIDTH = 350;
const STEP = 100;
const FIRST_Y = 42;
const SWING = [0, 64, 96, 64, 0, -64, -96, -64] as const;
/** Từ tâm khiên Final Test tới đáy nhãn dưới khiên (632 − 542 ở Figma). */
const FINAL_TAIL = 90;

export interface PathPoint {
  x: number;
  y: number;
}

export interface LessonPathLayout {
  height: number;
  nodes: PathPoint[];
  final: PathPoint;
  /** Đường nối toàn bộ node và khiên. */
  fullPath: string;
  /** Phần đã đi (tới bài tiếp theo, hoặc tới khiên khi học xong); null khi chưa có. */
  donePath: string | null;
  /** Vị trí Thỏ dẫn đường cạnh bài tiếp theo (góc trên trái, khung 76 rộng). */
  guide: PathPoint | null;
}

function pathThrough(points: readonly PathPoint[]): string {
  const [first, ...rest] = points;
  if (!first) return '';
  let d = `M${first.x} ${first.y}`;
  let prev = first;
  for (const p of rest) {
    const mid = prev.y + STEP / 2;
    d += ` C${prev.x} ${mid} ${p.x} ${mid} ${p.x} ${p.y}`;
    prev = p;
  }
  return d;
}

/**
 * Bố cục đường zig-zag: Topic lẻ uốn sang phải, Topic chẵn sang trái (như Figma Topic 1/2/3); khiên nằm thẳng
 * dưới bài cuối. Độ lệch co theo chiều rộng màn.
 */
export function lessonPathLayout(topic: TopicView, width: number): LessonPathLayout {
  const cx = width / 2;
  const k = width / FIGMA_WIDTH;
  const sign = topic.order % 2 === 1 ? 1 : -1;
  const nodes = topic.lessons.map((_, i) => ({ x: cx + sign * SWING[i % SWING.length]! * k, y: FIRST_Y + STEP * i }));
  const last = nodes[nodes.length - 1];
  const final = { x: last ? last.x : cx, y: FIRST_Y + STEP * nodes.length };
  const all = [...nodes, final];

  const currentIndex = topic.lessons.findIndex((l) => l.state === 'current');
  const allDone = topic.lessons.length > 0 && topic.lessons.every((l) => l.state === 'done');
  const reached = currentIndex >= 0 ? currentIndex : allDone ? nodes.length : -1;
  const donePath = reached > 0 ? pathThrough(all.slice(0, reached + 1)) : null;

  const current = currentIndex >= 0 ? nodes[currentIndex]! : null;
  const guide = current
    ? { x: current.x <= cx ? current.x + 50 : current.x - 50 - 76, y: current.y - 38 }
    : null;

  return { height: final.y + FINAL_TAIL, nodes, final, fullPath: pathThrough(all), donePath, guide };
}
