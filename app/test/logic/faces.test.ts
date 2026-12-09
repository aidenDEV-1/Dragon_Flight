import { describe, expect, it } from 'vitest';
import { coverCrop, faceTextureKey, pickFaceIndex } from '../../src/logic/faces';

describe('photo faces', () => {
  it('face 0 keeps the base key, photos get @n', () => {
    expect(faceTextureKey('enemy', 0)).toBe('enemy');
    expect(faceTextureKey('enemy-defender-s1', 3)).toBe('enemy-defender-s1@3');
  });

  it('picks the alien without photos, otherwise 1..count', () => {
    expect(pickFaceIndex(0.5, 0)).toBe(0);
    expect(pickFaceIndex(0, 4)).toBe(1);
    expect(pickFaceIndex(0.999, 4)).toBe(4);
    expect(pickFaceIndex(1, 4)).toBe(4); // edge guard
  });

  it('cover crop takes the centered square', () => {
    expect(coverCrop(400, 300)).toEqual({ sx: 50, sy: 0, size: 300 });
    expect(coverCrop(96, 96)).toEqual({ sx: 0, sy: 0, size: 96 });
  });
});
