/* eslint-disable @typescript-eslint/no-explicit-any, no-console */

import { NextRequest, NextResponse } from 'next/server';

import { getAuthInfoFromCookie } from '@/lib/auth';
import { DEFAULT_VIDEO_CACHE_LIMIT_GB, getConfig } from '@/lib/config';
import { isAdmin } from '@/lib/users';
import { getRuntimeSnapshot } from '@/lib/video-cache-runtime';
import {
  cacheSegmentBatch,
  deleteEpisode,
  deleteEpisodeHash,
  evictVideoCache,
  fetchUpstream,
  fromBase64Url,
  getEpisodeStatus,
  getVideoCacheBucket,
  getVideoCacheStats,
  listEpisodes,
  mapWithConcurrency,
  parseSafeUrl,
  playlistKey,
  purgeDeadSegments,
  rememberPlaylistSegments,
  rewritePlaylist,
  FILTER_ALGO_VERSION,
} from '@/lib/video-cache';
import { getVideoRuntime } from '@/lib/video-cache-runtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function requireAdmin(
  request: NextRequest
): Promise<{ ok: true } | { ok: false; response: NextResponse }> {
  const authInfo = getAuthInfoFromCookie(request);
  if (!authInfo || !authInfo.username) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    };
  }
  const username = authInfo.username;
  if (username !== process.env.USERNAME && !(await isAdmin(username))) {
    return {
      ok: false,
      response: NextResponse.json({ error: '权限不足' }, { status: 401 }),
    };
  }
  return { ok: true };
}

async function readLimitGB(): Promise<number> {
  try {
    const config = await getConfig();
    const configured = Number(config?.SiteConfig?.VideoCacheLimitGB);
    return Number.isFinite(configured)
      ? configured
      : DEFAULT_VIDEO_CACHE_LIMIT_GB;
  } catch (err) {
    console.error('读取视频缓存上限失败，使用默认值:', err);
    return DEFAULT_VIDEO_CACHE_LIMIT_GB;
  }
}

/** 查询统计与列表；带 u 参数时查询某一集的缓存状态 */
export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;

    const u = request.nextUrl.searchParams.get('u');
    if (u) {
      let episodeUrl: string;
      try {
        episodeUrl = fromBase64Url(u);
      } catch {
        return NextResponse.json({ error: 'Invalid url' }, { status: 400 });
      }
      const status = await getEpisodeStatus(episodeUrl);
      return NextResponse.json(status, {
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    const [stats, episodes, limitGB, runtimeInfo] = await Promise.all([
      getVideoCacheStats(),
      listEpisodes(),
      readLimitGB(),
      getRuntimeSnapshot().catch(() => null),
    ]);
    return NextResponse.json(
      { ...stats, limitGB, episodes, runtime: runtimeInfo },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('获取视频缓存信息失败:', error);
    return NextResponse.json(
      { error: '获取视频缓存信息失败', details: (error as Error).message },
      { status: 500 }
    );
  }
}

/**
 * 管理操作（仅管理员）：
 * - action=cache  缓存一批分片（body: { url, title?, offset? }），前端按 nextOffset 循环调用直到 done
 * - action=delete 删除某集缓存（body: { url }）
 * - action=evict  按容量上限淘汰最久未访问的整集
 */
export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;

    let body: any = {};
    try {
      body = await request.json();
    } catch {
      // 允许无 body
    }
    const action = body?.action || 'cache';

    if (action === 'delete') {
      if (!body?.url) {
        return NextResponse.json({ error: '缺少 url' }, { status: 400 });
      }
      const result = await deleteEpisode(body.url);
      return NextResponse.json(
        { ok: true, ...result },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (action === 'deleteBatch') {
      const urls: unknown = body?.urls;
      if (!Array.isArray(urls) || urls.length === 0) {
        return NextResponse.json({ error: '缺少 urls' }, { status: 400 });
      }
      let deleted = 0;
      let incomplete = 0;
      for (const u of urls) {
        if (typeof u !== 'string' || !u) continue;
        try {
          // 「hash:」前缀条目为无播放地址的残留目录，直接按集哈希清理
          const r = u.startsWith('hash:')
            ? await deleteEpisodeHash(u.slice(5))
            : await deleteEpisode(u);
          deleted++;
          if (!r.complete) incomplete++;
        } catch (err) {
          console.error('[video-cache] 批量删除失败:', u, err);
          incomplete++;
        }
      }
      return NextResponse.json(
        { ok: true, requested: urls.length, deleted, incomplete },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (action === 'evict') {
      const limitGB = await readLimitGB();
      const result = await evictVideoCache(limitGB * 1024 * 1024 * 1024);
      return NextResponse.json(
        { ok: true, ...result },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // 重建分片索引与播放列表：强制回源上游最新列表，覆盖被污染的缓存播放列表与 idx，
    // 剔除历史混入的失效/垃圾条目（上游已 404 的旧分片等）
    if (action === 'rebuildIndex') {
      const bucket = getVideoCacheBucket();
      if (!bucket) {
        return NextResponse.json({ error: 'VIDEO_CACHE 未绑定' }, { status: 400 });
      }
      const entries = await listEpisodes();
      let rebuilt = 0;
      let cleaned = 0;
      let failed = 0;
      await mapWithConcurrency(
        entries.filter((e) => !e.orphan && e.src && e.bytes > 0),
        3,
        async (entry) => {
          try {
            const target = parseSafeUrl(entry.src);
            if (!target) return;
            // 强制回源：不用缓存播放列表（可能已被污染），以上游当前列表为准；
            // 不可达源快速失败（20s 超时），避免单个坏源拖垮整体
            const res = await fetchUpstream(target, undefined, 20_000);
            if (!res.ok) {
              failed++;
              return;
            }
            const cleanText = await purgeDeadSegments(await res.text(), entry.src);
            const { text, refs } = rewritePlaylist(cleanText, entry.src, entry.epHash);
            if (refs.length === 0) return;
            await bucket.put(playlistKey(entry.epHash), text, {
              customMetadata: {
                src: entry.src.slice(0, 512),
                title: entry.title,
                count: '0',
                lastAccess: String(Date.now()),
                bytes: String(entry.bytes),
                source: entry.source,
                vid: entry.vid,
                epIndex: String(entry.epIndex),
                epTotal: String(entry.epTotal),
                ver: String(FILTER_ALGO_VERSION),
              },
            });
            // rememberPlaylistSegments 过滤子列表并双写内存 L1 + Redis L2
            rememberPlaylistSegments(entry.epHash, refs);
            rebuilt++;
          } catch (err) {
            console.error('[video-cache] 重建索引失败:', entry.epHash, err);
            failed++;
          }
        }
      );
      // 残留目录没有播放列表，其索引必然是污染数据，直接清空
      for (const entry of entries) {
        if (entry.orphan) {
          try {
            await getVideoRuntime().saveIndex(entry.epHash, []);
            cleaned++;
          } catch {
            // ignore
          }
        }
      }
      return NextResponse.json(
        { ok: true, rebuilt, cleaned, failed },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (action === 'cache') {
      if (!body?.url) {
        return NextResponse.json({ error: '缺少 url' }, { status: 400 });
      }
      const offset = Number.isFinite(Number(body?.offset))
        ? Math.max(0, Math.floor(Number(body.offset)))
        : 0;
      const result = await cacheSegmentBatch(body.url, offset, body?.title, {
        source: typeof body?.source === 'string' ? body.source : undefined,
        vid: typeof body?.vid === 'string' ? body.vid : undefined,
        epIndex: Number.isFinite(Number(body?.epIndex))
          ? Number(body.epIndex)
          : undefined,
        epTotal: Number.isFinite(Number(body?.epTotal))
          ? Number(body.epTotal)
          : undefined,
      });
      // 整集缓存完成后做一次容量检查（上限为 0 时表示不限制）
      if (result.done) {
        const limitGB = await readLimitGB();
        if (limitGB > 0) {
          await evictVideoCache(limitGB * 1024 * 1024 * 1024);
        }
      }
      return NextResponse.json(
        { ok: true, ...result },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json({ error: '未知操作' }, { status: 400 });
  } catch (error) {
    console.error('视频缓存操作失败:', error);
    return NextResponse.json(
      { error: '视频缓存操作失败', details: (error as Error).message },
      { status: 500 }
    );
  }
}
