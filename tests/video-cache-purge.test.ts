import { afterEach, describe, expect, it, vi } from 'vitest';

import { purgeDeadSegments } from '@/lib/video-cache';

function buildTwoDirPlaylist(): string {
  const lines: string[] = ['#EXTM3U', '#EXT-X-VERSION:3'];
  for (let i = 0; i < 20; i++) {
    lines.push(`#EXTINF:5.0,`, `/video/main/seg${String(i).padStart(4, '0')}.ts`);
  }
  for (let i = 0; i < 20; i++) {
    lines.push(`#EXTINF:5.0,`, `/ad/xxx/000${i}.ts`);
  }
  return lines.join('\n');
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('死链目录剔除（purgeDeadSegments）', () => {
  it('整目录 404 的分片组被剔除，正常目录保留', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (String(url).includes('/ad/')) {
          return new Response(null, { status: 404 });
        }
        return new Response(null, { status: 206 });
      })
    );
    const cleaned = await purgeDeadSegments(buildTwoDirPlaylist(), 'https://up/vod/index.m3u8');
    expect(cleaned).not.toContain('/ad/xxx/');
    expect(cleaned).toContain('/video/main/seg0000.ts');
    expect(cleaned).toContain('/video/main/seg0019.ts');
    // 20 正片分片 + 20 EXTINF 伴随行 + 头部 2 行（广告目录的分片与伴随行全删）
    const kept = cleaned.split('\n').filter((l) => l.trim() !== '');
    expect(kept.length).toBe(42);
  });

  it('样本存活时不剔除任何目录', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 206 }))
    );
    const original = buildTwoDirPlaylist();
    const cleaned = await purgeDeadSegments(original, 'https://up/vod/index.m3u8');
    expect(cleaned).toContain('/ad/xxx/');
    expect(cleaned).toContain('/video/main/');
  });

  it('全部目录都死时保守返回原文', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 404 }))
    );
    const original = buildTwoDirPlaylist();
    const cleaned = await purgeDeadSegments(original, 'https://up/vod/index.m3u8');
    expect(cleaned).toBe(original);
  });

  it('网络异常视为存活（保守不误删）', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('network error');
      })
    );
    const original = buildTwoDirPlaylist();
    const cleaned = await purgeDeadSegments(original, 'https://up/vod/index.m3u8');
    expect(cleaned).toBe(original);
  });
});
