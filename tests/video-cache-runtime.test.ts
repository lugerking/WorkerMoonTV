import { describe, expect, it } from 'vitest';

import {
  decodeRewrittenRefs,
  deleteEpisodeHash,
  evictVideoCache,
  getNextSegmentUrls,
  listEpisodes,
  mapWithConcurrency,
  prefetchWindowForSpeed,
  rememberPlaylistSegments,
  type R2BucketLike,
} from '@/lib/video-cache';
import { getVideoRuntime } from '@/lib/video-cache-runtime';

/* ---------------- 运行时状态层（内存后端） ---------------- */

describe('视频缓存运行时层（内存后端）', () => {
  it('分片索引保存与读取', async () => {
    const store = getVideoRuntime();
    await store.saveIndex('epX', ['a.ts', 'b.ts']);
    expect(await store.loadIndex('epX')).toEqual(['a.ts', 'b.ts']);
    expect(await store.loadIndex('不存在')).toBeNull();
  });

  it('活跃标记在 TTL 内有效', async () => {
    const store = getVideoRuntime();
    await store.markActive('epY');
    expect(await store.isActive('epY')).toBe(true);
    expect(await store.isActive('epZ')).toBe(false);
  });

  it('容量账本累加', async () => {
    const store = getVideoRuntime();
    await store.addSize('epW', 100);
    await store.addSize('epW', 250);
    expect(await store.getSize('epW')).toBe(350);
  });

  it('统计计数与读取', async () => {
    const store = getVideoRuntime();
    await store.incrStat('hit');
    await store.incrStat('hit', 2);
    await store.incrStat('miss');
    const stats = await store.getStats();
    expect(stats.hit).toBeGreaterThanOrEqual(3);
    expect(stats.miss).toBeGreaterThanOrEqual(1);
  });

  it('上游测速 EMA：首次采样即原值，后续加权', async () => {
    const store = getVideoRuntime();
    await store.recordHostSpeed('cdn.example.com', 1.0);
    expect(await store.getHostSpeed('cdn.example.com')).toBeCloseTo(1.0);
    await store.recordHostSpeed('cdn.example.com', 0.0);
    // 0.7 * 1.0 + 0.3 * 0.0
    expect(await store.getHostSpeed('cdn.example.com')).toBeCloseTo(0.7);
    expect(await store.getHostSpeed('其他源')).toBeNull();
  });
});

/* ---------------- 自适应预取窗口 ---------------- */

describe('自适应预取窗口', () => {
  it('无测速数据时用基础窗口 5', () => {
    expect(prefetchWindowForSpeed(null)).toBe(5);
    expect(prefetchWindowForSpeed(undefined)).toBe(5);
  });

  it('快源(≥500KB/s)少取、中等(≥100KB/s)多取、慢源取上限', () => {
    expect(prefetchWindowForSpeed(1.0)).toBe(4); // 1000KB/s
    expect(prefetchWindowForSpeed(0.5)).toBe(4);
    expect(prefetchWindowForSpeed(0.2)).toBe(8); // 200KB/s
    expect(prefetchWindowForSpeed(0.1)).toBe(8);
    expect(prefetchWindowForSpeed(0.031)).toBe(12); // 31KB/s（fengbao14 实测）
  });
});

/* ---------------- 持久索引 L2 ---------------- */

describe('索引双写（内存 L1 + 运行时 L2）', () => {
  it('rememberPlaylistSegments 过滤子列表并双写', async () => {
    rememberPlaylistSegments('epR', ['https://c/1.ts', 'https://c/sub.m3u8', 'https://c/2.ts']);
    expect(getNextSegmentUrls('epR', 'https://c/1.ts')).toEqual(['https://c/2.ts']);
    // L2 运行时层可读到（重启恢复路径）
    expect(await getVideoRuntime().loadIndex('epR')).toEqual([
      'https://c/1.ts',
      'https://c/2.ts',
    ]);
  });

  it('decodeRewrittenRefs 还原改写文本中的上游地址', () => {
    const text = '#EXTM3U\n/api/video-cache?u=aHR0cHM6Ly9jL2EudHM=&ep=e&v=2\n';
    expect(decodeRewrittenRefs(text)).toEqual(['https://c/a.ts']);
  });
});

/* ---------------- 淘汰保护 ---------------- */

interface FakeObj {
  text: () => Promise<string>;
  customMetadata?: Record<string, string>;
}

function makeFakeBucket(
  episodes: Array<{ epHash: string; bytes: number; lastAccess: number }>,
  orphanHashes: string[] = []
) {
  const store = new Map<string, FakeObj>();
  for (const ep of episodes) {
    store.set(`v/${ep.epHash}/playlist.m3u8`, {
      text: async () => '#EXTM3U\n',
      customMetadata: {
        src: `https://cdn/${ep.epHash}.m3u8`,
        bytes: String(ep.bytes),
        lastAccess: String(ep.lastAccess),
      },
    });
  }
  // 孤儿目录：只有分片文件、没有播放列表（旧版本残留）
  for (const h of orphanHashes) {
    store.set(`v/${h}/s/seg1`, { text: async () => 'seg' });
  }
  const bucket: R2BucketLike & { deleted: string[] } = {
    deleted: [],
    async get(key: string) {
      return store.get(key) ?? null;
    },
    async put() {
      return {};
    },
    async delete(key: string) {
      this.deleted.push(key);
      store.delete(key);
    },
    async head() {
      return null;
    },
    async list(options?: any) {
      const prefix: string = options?.prefix ?? '';
      const keys = [...store.keys()].filter((k) => k.startsWith(prefix));
      if (options?.delimiter) {
        // 聚合模式：返回去重后的集目录前缀
        const prefixes = [...new Set(keys.map((k) => k.split('/')[0] + '/' + k.split('/')[1] + '/'))];
        return { objects: [], delimitedPrefixes: prefixes, truncated: false };
      }
      return { objects: keys.map((k) => ({ key: k, size: 0 })), truncated: false };
    },
  };
  return bucket;
}

describe('容量淘汰（保护活跃集 + 运行时容量账本）', () => {
  it('活跃集被跳过，淘汰的是最久未访问且未活跃的集', async () => {
    const store = getVideoRuntime();
    const bucket = makeFakeBucket([
      { epHash: 'old', bytes: 400, lastAccess: 100 },
      { epHash: 'mid', bytes: 400, lastAccess: 200 },
      { epHash: 'activeOld', bytes: 400, lastAccess: 50 },
    ]);
    // activeOld 最久未访问但正在播放 → 必须跳过
    await store.markActive('activeOld');

    const result = await evictVideoCache(700, {
      bucket,
      isActive: (h) => store.isActive(h),
      getSize: (h) => store.getSize(h),
    });

    // 总量 1200 → 淘汰 old(400) 后 800 仍超限 → 再淘汰 mid(400) → 400 ≤ 700
    expect(result.beforeBytes).toBe(1200);
    expect(result.removedEpisodes).toBe(2);
    expect(result.afterBytes).toBe(400);
    // activeOld 最久未访问但正在播放 → 必须保留
    expect(bucket.deleted.some((k) => k.startsWith('v/old/'))).toBe(true);
    expect(bucket.deleted.some((k) => k.startsWith('v/mid/'))).toBe(true);
    expect(bucket.deleted.some((k) => k.startsWith('v/activeOld/'))).toBe(false);
  });

  it('运行时容量账本大于元数据时以账本为准', async () => {
    const store = getVideoRuntime();
    const bucket = makeFakeBucket([
      { epHash: 'a', bytes: 100, lastAccess: 100 },
      { epHash: 'b', bytes: 100, lastAccess: 200 },
    ]);
    // a 的实时缓存写入未反映在元数据：账本 800 > 元数据 100
    await store.addSize('a', 800);

    const result = await evictVideoCache(300, {
      bucket,
      isActive: (h) => store.isActive(h),
      getSize: (h) => store.getSize(h),
    });

    // 元数据账本 100，运行时账本 800 → 取大者 900（账本为磁盘真值）
    // a 淘汰后 900-800=100 ≤ 300，b 保留
    expect(result.beforeBytes).toBe(900);
    expect(result.removedEpisodes).toBe(1);
    expect(result.afterBytes).toBe(100);
    expect(bucket.deleted.some((k) => k.startsWith('v/a/'))).toBe(true);
    expect(bucket.deleted.some((k) => k.startsWith('v/b/'))).toBe(false);
  });

  it('全部活跃时不做淘汰', async () => {
    const store = getVideoRuntime();
    const bucket = makeFakeBucket([
      { epHash: 'x', bytes: 500, lastAccess: 1 },
      { epHash: 'y', bytes: 500, lastAccess: 2 },
    ]);
    await store.markActive('x');
    await store.markActive('y');

    const result = await evictVideoCache(100, {
      bucket,
      isActive: (h) => store.isActive(h),
      getSize: (h) => store.getSize(h),
    });

    expect(result.removedEpisodes).toBe(0);
    expect(result.afterBytes).toBe(1000);
    expect(result.incomplete).toBe(true);
    expect(bucket.deleted.length).toBe(0);
  });
});

describe('孤儿残留目录（无播放列表）', () => {
  it('listEpisodes 列出孤儿条目，字节取运行时账本', async () => {
    const store = getVideoRuntime();
    const orphanHash = 'b'.repeat(64);
    await store.setSize(orphanHash, 500);
    const bucket = makeFakeBucket(
      [{ epHash: 'a', bytes: 100, lastAccess: 100 }],
      [orphanHash]
    );

    const entries = await listEpisodes(bucket);
    const orphan = entries.find((e) => e.epHash === orphanHash);
    expect(orphan).toBeDefined();
    expect(orphan!.orphan).toBe(true);
    expect(orphan!.bytes).toBe(500);
    expect(orphan!.src).toBe('');
    // 正常条目不受影响
    const normal = entries.find((e) => e.epHash === 'a');
    expect(normal!.orphan).toBeUndefined();
  });

  it('deleteEpisodeHash 清理残留目录并重置账本', async () => {
    const store = getVideoRuntime();
    const orphanHash = 'c'.repeat(64);
    await store.setSize(orphanHash, 500);
    const bucket = makeFakeBucket([], [orphanHash]);

    const result = await deleteEpisodeHash(orphanHash, bucket);
    expect(result.complete).toBe(true);
    expect(bucket.deleted.some((k) => k.startsWith(`v/${orphanHash}/`))).toBe(
      true
    );
    expect(await store.getSize(orphanHash)).toBe(0);
  });

  it('deleteEpisodeHash 拒绝非法哈希', async () => {
    const bucket = makeFakeBucket([], ['not-a-hash']);
    const result = await deleteEpisodeHash('not-a-hash', bucket);
    expect(result.deleted).toBe(0);
    expect(result.complete).toBe(false);
    expect(bucket.deleted.length).toBe(0);
  });
});

describe('自动缓存队列持久化', () => {
  it('队列与取消标记往返', async () => {
    const store = getVideoRuntime();
    const jobs = [
      {
        epHash: 'job1',
        url: 'https://cdn/1.m3u8',
        title: '剧A',
        extra: { source: 'src1', vid: 'v1', epIndex: 0, epTotal: 10 },
      },
      { epHash: 'job2', url: 'https://cdn/2.m3u8' },
    ];
    await store.saveAutoQueue(jobs);
    expect(await store.loadAutoQueue()).toEqual(jobs);

    await store.saveCancelledHashes(['h1', 'h2']);
    expect(await store.loadCancelledHashes()).toEqual(['h1', 'h2']);

    await store.saveAutoQueue([]);
    expect(await store.loadAutoQueue()).toEqual([]);
    await store.saveCancelledHashes([]);
    expect(await store.loadCancelledHashes()).toEqual([]);
  });

  it('mapWithConcurrency 保持结果顺序', async () => {
    const items = [1, 2, 3, 4, 5, 6, 7];
    const results = await mapWithConcurrency(items, 3, async (n) => n * 10);
    expect(results).toEqual(items.map((n) => n * 10));
  });
});
