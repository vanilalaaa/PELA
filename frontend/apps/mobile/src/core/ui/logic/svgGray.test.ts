import { describe, expect, it } from 'vitest';
import { grayscaleSvg } from './svgGray';

describe('grayscaleSvg', () => {
  it('khớp art Locked của Figma (độ sáng Rec.709)', () => {
    expect(grayscaleSvg('<path fill="#FFD84A" stroke="#8a5f00"/>')).toBe('<path fill="#D6D6D6" stroke="#616161"/>');
  });
  it('giữ nguyên màu tên và mã 3 ký tự', () => {
    expect(grayscaleSvg('<path fill="white" stroke="#fff"/>')).toBe('<path fill="white" stroke="#fff"/>');
  });
});
