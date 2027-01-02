import { describe, expect, it } from 'vitest';

import { isWatchedFinished, WATCHED_RATIO_THRESHOLD } from '@/lib/video-cache-auto';

describe('自动缓存：看完判定', () => {
  it('阈值常量为 0.9', () => {
    expect(WATCHED_RATIO_THRESHOLD).toBe(0.9);
  });

  it('进度 ≥90% 视为看完', () => {
    expect(isWatchedFinished(0.9)).toBe(true);
    expect(isWatchedFinished(0.95)).toBe(true);
    expect(isWatchedFinished(1)).toBe(true);
    expect(isWatchedFinished(0.89)).toBe(false);
    expect(isWatchedFinished(0)).toBe(false);
  });

  it('非法输入视为未看完', () => {
    expect(isWatchedFinished(undefined)).toBe(false);
    expect(isWatchedFinished(null)).toBe(false);
    expect(isWatchedFinished(Number.NaN)).toBe(false);
    expect(isWatchedFinished(Number.POSITIVE_INFINITY)).toBe(false);
  });
});
