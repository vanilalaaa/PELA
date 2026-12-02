import { describe, expect, it } from 'vitest';
import { avatarToneFor } from './avatarTone';

describe('avatarToneFor', () => {
  it('ổn định theo tên và luôn là một trong 5 tông', () => {
    expect(avatarToneFor('Bảo Ngọc')).toBe(avatarToneFor('Bảo Ngọc'));
    expect(['amber', 'mint', 'lilac', 'blue', 'coral']).toContain(avatarToneFor('Hà An'));
    expect(avatarToneFor('')).toBe('amber');
  });
});
