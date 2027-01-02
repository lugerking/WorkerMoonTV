/* eslint-disable @typescript-eslint/no-explicit-any, no-console */

/**
 * 自动缓存（播放侧驱动）。
 *
 * 开启后（管理配置 SiteConfig.AutoCacheEnabled）：
 * - 播放页每次切换集时上报「当前集 + 下一集」，服务端排队整集缓存
 *   （当前集优先，逐批串行，避免带宽打满影响播放）；
 * - 上报「看完的集」（观看进度 ≥90% 后离开该集）→ 自动清理该集缓存，
 *   磁盘占用随观看滚动，长期停留在「正在看 + 接下来要看」的集合上。
 *
 * 安全边界：
 * - 已在活跃播放窗口内的集不删除（他人可能正在观看同一集）；
 * - 队列去重 + 长度上限，重复上报与异常刷屏不会打爆上游。
 */

import {
  cacheSegmentsByList,
  deleteEpisode,
  episodeHash,
  EpisodeMeta,
  getOrCreatePlaylist,
  getVideoCacheBucket,
  parseSafeUrl,
  resolveSegments,
} from './video-cache';
import { getVideoRuntime } from './video-cache-runtime';
import { getConfig } from './config';

export const WATCHED_RATIO_THRESHOLD = 0.9;

export function isWatchedFinished(ratio: number | undefined | null): boolean {
  return typeof ratio === 'number' && Number.isFinite(ratio) && ratio >= WATCHED_RATIO_THRESHOLD;
}

export async function isAutoCacheEnabled(): Promise<boolean> {
  try {
    const config = await getConfig();
    return config?.SiteConfig?.AutoCacheEnabled === true;
  } catch {
    return false;
  }
}

/* ---------------- 整集缓存队列（全局串行，去重，重启可恢复） ---------------- */

interface AutoJob {
  epHash: string;
  url: string;
  title?: string;
  extra?: EpisodeMeta;
}

const MAX_QUEUE = 4;
const queue: AutoJob[] = [];
const queuedHashes = new Set<string>();
const cancelledHashes = new Set<string>();
let draining = false;

/** 队列/取消集合变化后同步到运行时层（尽力而为，不阻塞主流程） */
function persistQueue(): void {
  const jobs = queue.map((j) => ({
    epHash: j.epHash,
    url: j.url,
    title: j.title,
    extra: j.extra,
  }));
  void getVideoRuntime()
    .saveAutoQueue(jobs)
    .catch(() => undefined);
}

function persistCancelled(): void {
  void getVideoRuntime()
    .saveCancelledHashes(Array.from(cancelledHashes))
    .catch(() => undefined);
}

/**
 * 服务启动/首次使用时恢复持久化队列与取消标记（合并式：不清空本次已入队任务）。
 * instrumentation 在进程启动时调用；播放请求路径也会惰性触发。
 */
export function ensureQueueRestored(): Promise<void> {
  return restoredPromise ??= (async () => {
    try {
      const runtime = getVideoRuntime();
      const [jobs, cancelled] = await Promise.all([
        runtime.loadAutoQueue(),
        runtime.loadCancelledHashes(),
      ]);
      if (jobs) {
        for (const job of jobs) {
          if (!job?.epHash || !job?.url || queuedHashes.has(job.epHash)) continue;
          queue.push(job);
          queuedHashes.add(job.epHash);
        }
      }
      if (cancelled) {
        for (const h of cancelled) cancelledHashes.add(h);
      }
    } catch {
      // 恢复失败不影响新任务
    }
    // 恢复出的遗留任务继续跑
    drainQueue();
  })();
}
let restoredPromise: Promise<void> | null = null;

/** 单集整缓存：解析一次播放列表，逐批循环（已缓存分片 head 跳过） */
async function ensureEpisodeCached(job: AutoJob): Promise<void> {
  const bucket = getVideoCacheBucket();
  if (!bucket) return;
  const { epHash, refs } = await getOrCreatePlaylist(job.url, job.title, job.extra);
  const segments = await resolveSegments(epHash, refs);
  let offset = 0;
  for (let i = 0; i < 500; i++) {
    // 任务被取消（该集被判定看完、正在删除）：立即中止，避免删后重写
    if (cancelledHashes.has(epHash)) return;
    const r = await cacheSegmentsByList(
      bucket,
      epHash,
      segments,
      offset,
      job.url,
      job.title,
      job.extra
    );
    if (r.done || r.nextOffset <= offset) break;
    offset = r.nextOffset;
  }
}

function drainQueue() {
  if (draining) return;
  draining = true;
  void (async () => {
    try {
      while (queue.length > 0) {
        const job = queue.shift()!;
        persistQueue();
        try {
          await ensureEpisodeCached(job);
        } catch (err) {
          console.error('[video-cache-auto] 整集缓存失败:', job.url, err);
        } finally {
          queuedHashes.delete(job.epHash);
        }
      }
    } finally {
      draining = false;
      persistQueue();
    }
  })();
}

/** 排队整集缓存；去重 + 队列上限 */
export function scheduleAutoCacheJobs(
  urls: Array<string | undefined | null>,
  title?: string,
  extra?: EpisodeMeta
): { queued: string[] } {
  const valid = urls.filter(
    (u): u is string => typeof u === 'string' && u.length > 0 && !!parseSafeUrl(u)
  );
  // 异步算哈希并入队（避免同步阻塞请求路径）；先恢复持久化队列避免与遗留任务冲突
  void (async () => {
    await ensureQueueRestored();
    for (const url of valid) {
      const epHash = await episodeHash(url);
      // 新的播放意图覆盖旧的取消标记（该集被看完删除后再次观看可重新缓存）
      if (cancelledHashes.delete(epHash)) persistCancelled();
      if (queuedHashes.has(epHash)) continue;
      const job: AutoJob = { epHash, url, title, extra };
      queue.push(job);
      queuedHashes.add(epHash);
      // 队列超限时丢弃最旧的未开始任务
      while (queue.length > MAX_QUEUE) {
        const dropped = queue.shift()!;
        queuedHashes.delete(dropped.epHash);
      }
    }
    persistQueue();
    drainQueue();
  })();
  return { queued: valid };
}

/** 看完的集：取消该集的缓存任务（若在队列/执行中）并删除缓存（活跃窗口内的跳过） */
export async function deleteFinishedEpisode(
  finishedUrl: string
): Promise<{ ok: boolean; skipped?: string }> {
  const target = parseSafeUrl(finishedUrl);
  if (!target) return { ok: false, skipped: 'invalid' };
  await ensureQueueRestored();
  const epHash = await episodeHash(finishedUrl);
  // 先取消该集的排队/执行中任务，再删除，避免「删掉又被任务重写」的竞态
  cancelledHashes.add(epHash);
  persistCancelled();
  const before = queue.length;
  for (let i = queue.length - 1; i >= 0; i--) {
    if (queue[i].epHash === epHash) {
      queue.splice(i, 1);
    }
  }
  if (queue.length !== before) persistQueue();
  try {
    if (await getVideoRuntime().isActive(epHash)) {
      return { ok: false, skipped: 'active' };
    }
  } catch {
    // 运行时层不可用则不保护，直接删
  }
  const r = await deleteEpisode(finishedUrl);
  return { ok: r.complete };
}

/** 供 API 路由调用：处理一次播放侧上报 */
export async function handleAutoCacheReport(body: any): Promise<{
  enabled: boolean;
  queued: string[];
  finished?: string;
}> {
  const adminEnabled = await isAutoCacheEnabled();
  // 剧集级开关：播放页用户自行开启（per-user per-show，存于其浏览器本地）
  const selfEnabled = body?.selfEnabled === true;
  if (!adminEnabled && !selfEnabled) return { enabled: false, queued: [] };

  const currentUrl = typeof body?.currentUrl === 'string' ? body.currentUrl : '';
  const nextUrl = typeof body?.nextUrl === 'string' ? body.nextUrl : '';
  const finishedUrl = typeof body?.finishedUrl === 'string' ? body.finishedUrl : '';
  const title = typeof body?.title === 'string' ? body.title.slice(0, 200) : undefined;
  const extra: EpisodeMeta = {
    source: typeof body?.source === 'string' ? body.source.slice(0, 100) : undefined,
    vid: typeof body?.vid === 'string' ? body.vid.slice(0, 100) : undefined,
    epIndex: Number.isFinite(Number(body?.epIndex)) ? Number(body.epIndex) : undefined,
    epTotal: Number.isFinite(Number(body?.epTotal)) ? Number(body.epTotal) : undefined,
  };

  // 看完的集不再入队（避免「删除后又整集重缓存」的竞态）
  const urls = [currentUrl, nextUrl].filter(
    (u) => u && (!finishedUrl || u !== finishedUrl)
  );
  const { queued } = scheduleAutoCacheJobs(urls, title, extra);

  let finished: string | undefined;
  if (finishedUrl && isWatchedFinished(Number(body?.finishedRatio))) {
    void (async () => {
      try {
        await deleteFinishedEpisode(finishedUrl);
      } catch (err) {
        console.error('[video-cache-auto] 清理看完的集失败:', finishedUrl, err);
      }
    })();
    finished = finishedUrl;
  }

  return { enabled: true, queued, finished };
}