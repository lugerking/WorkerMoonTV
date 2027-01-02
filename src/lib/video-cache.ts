/* eslint-disable @typescript-eslint/no-explicit-any, no-console */

/**
 * 视频缓存（R2，全局共享）。
 *
 * 设计要点：
 * - 以「单集」为单位缓存：缓存该集的 m3u8（已改写）与其 ts 分片；
 * - 存储键 `v/<epHash>/...`，epHash = sha256(该集原始 m3u8 地址)，与用户无关 → 同一集只存一份；
 * - 播放列表在服务端改写：分片相对地址解析为绝对地址后改为走本站代理，
 *   （WebKit 原生 HLS 不经过 hls.js，改写必须做在服务端，否则浏览器会按 /api/ 解析相对路径）；
 * - 回源受 Worker 单次调用的子请求数与 CPU 限制，整集缓存按批次进行，由前端循环驱动。
 */

/** 单次批量缓存的分片数：受 Worker 单次调用子请求数限制，须保守 */
export const CACHE_BATCH_SIZE = 10;
/** 单次批量删除的对象数 */
const DELETE_BATCH_SIZE = 40;
/** 单个分片写入缓存的体积上限（32MB），超过则不缓存，避免 Worker 内存溢出 */
export const MAX_SEGMENT_BYTES = 32 * 1024 * 1024;

export interface R2ObjectLike {
  arrayBuffer(): Promise<ArrayBuffer>;
  text(): Promise<string>;
  size?: number;
  customMetadata?: Record<string, string>;
}

export interface R2BucketLike {
  get(key: string): Promise<R2ObjectLike | null>;
  put(key: string, value: ArrayBuffer | string, options?: any): Promise<any>;
  delete(key: string): Promise<void>;
  head(key: string): Promise<R2ObjectLike | null>;
  list(options?: any): Promise<{
    objects: Array<{ key: string; size?: number; customMetadata?: Record<string, string> }>;
    delimitedPrefixes?: string[];
    truncated?: boolean;
    cursor?: string;
  }>;
}

import { getLocalDiskBucket, reconcileLocalVideoCache } from './r2-local';
import { filterM3u8Ads } from './m3u8-filter';
import { getVideoRuntime } from './video-cache-runtime';
import { DEFAULT_VIDEO_CACHE_LIMIT_GB, getConfig } from './config';

function getCloudflareContext(): any {
  try {
    return (globalThis as any)[Symbol.for('__cloudflare-context__')];
  } catch {
    return null;
  }
}

export function getVideoCacheBucket(): R2BucketLike | null {
  try {
    const ctx = getCloudflareContext();
    const bucket = ctx?.env?.VIDEO_CACHE;
    if (bucket && typeof bucket.get === 'function') return bucket as R2BucketLike;
  } catch {
    // ignore
  }
  // 自托管（无 Cloudflare R2 绑定）：降级为本地磁盘缓存
  return getLocalDiskBucket('video');
}

export function runInBackground(promise: Promise<unknown>) {
  const safe = promise.catch((err) => {
    console.error('[video-cache] background task failed:', err);
  });
  try {
    const ctx = getCloudflareContext();
    const execution = ctx?.ctx ?? ctx;
    if (execution?.waitUntil) {
      execution.waitUntil(safe);
      return;
    }
  } catch {
    // ignore
  }
}

/* ---------------- 编码与哈希 ---------------- */

/**
 * 广告过滤算法版本。改写后的播放列表/分片代理 URL 会带上 v=<版本>：
 * 历史版本响应曾按 max-age=31536000 被浏览器长期缓存，算法升级后只有
 * 变更 URL 才能让旧客户端绕过旧缓存拿到新算法的过滤结果。
 * 修改 m3u8-filter 的过滤规则时必须递增此版本。
 */
export const FILTER_ALGO_VERSION = 3;

export function toBase64Url(input: string): string {
  return Buffer.from(input, 'utf-8').toString('base64url');
}

export function fromBase64Url(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf-8');
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/* ---------------- 回源（含 SSRF 防护） ---------------- */

function isBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.internal') || h.endsWith('.local')) {
    return true;
  }
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (ipv4) {
    const octets = ipv4.slice(1).map(Number);
    if (octets.some((n) => n > 255)) return false;
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  if (h === '::1' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80')) return true;
  return false;
}

export function parseSafeUrl(raw: string): URL | null {
  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return null;
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') return null;
  if (isBlockedHost(target.hostname)) return null;
  return target;
}

export async function fetchUpstream(
  target: URL,
  extraHeaders?: Record<string, string>,
  timeoutMs?: number
): Promise<Response> {
  const host = target.hostname.toLowerCase();
  const referer = host.includes('douban') ? 'https://movie.douban.com/' : `${target.origin}/`;
  return fetch(target.toString(), {
    headers: {
      Referer: referer,
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
      Accept: '*/*',
      ...extraHeaders,
    },
    // 管理操作/探测等需要快速失败的场景传入超时；播放路径不限制
    ...(timeoutMs ? { signal: AbortSignal.timeout(timeoutMs) } : {}),
  });
}

/** 有限并发的 map（保护上游：多连接叠加吞吐但不打爆） */
export async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}

/**
 * 单分片并行下载：上游 CDN 对单连接限速，用多条 Range 连接叠加吞吐；
 * 上游不支持 Range / 未知大小 / 小分片时回退单连接整取。
 * 返回 null 表示该资源不适合并行路径（调用方回退到原有单连接流式逻辑）。
 */
export async function fetchSegmentBuffer(
  target: URL,
  opts?: { connections?: number; chunkThreshold?: number }
): Promise<{ buf: ArrayBuffer; contentType: string } | null> {
  const conns = Math.max(2, Math.min(8, opts?.connections ?? 6));
  const threshold = opts?.chunkThreshold ?? 128 * 1024;

  let probe: Response;
  try {
    probe = await fetchUpstream(target, { Range: 'bytes=0-0' }, 10_000);
  } catch {
    return null;
  }
  if (!probe.ok) return null;
  const contentRange = probe.headers.get('content-range') || '';
  const total = Number(contentRange.split('/')[1] || 0);
  const acceptRanges = (probe.headers.get('accept-ranges') || '').includes('bytes');
  const contentType = probe.headers.get('content-type') || 'video/mp2t';
  try {
    await probe.body?.cancel();
  } catch {
    // ignore
  }

  // 不支持 Range / 未知大小 / 小分片：单连接整取
  if (!acceptRanges || total <= 0 || total < threshold) return null;
  if (total > MAX_SEGMENT_BYTES) return null;

  // 均分区间并行拉取；任一失败回退单连接
  const seg = Math.ceil(total / conns);
  const ranges: Array<{ start: number; end: number }> = [];
  for (let i = 0; i < conns; i++) {
    const start = i * seg;
    const end = Math.min(total - 1, start + seg - 1);
    if (start > end) break;
    ranges.push({ start, end });
  }
  try {
    const parts = await Promise.all(
      ranges.map(async ({ start, end }) => {
        const res = await fetchUpstream(target, { Range: `bytes=${start}-${end}` }, 20_000);
        if (!res.ok || !res.body) throw new Error(`range ${res.status}`);
        const buf = await res.arrayBuffer();
        if (buf.byteLength !== end - start + 1) throw new Error('range size mismatch');
        return buf;
      })
    );
    const joined = new Uint8Array(total);
    let off = 0;
    for (const part of parts) {
      joined.set(new Uint8Array(part), off);
      off += part.byteLength;
    }
    return { buf: joined.buffer, contentType };
  } catch {
    return null;
  }
}

/* ---------------- 死链目录剔除 ---------------- */

function isSegmentLine(line: string): boolean {
  const t = line.trim();
  return t !== '' && !t.startsWith('#');
}

/** 「源+目录」指纹：分片 URL 去掉文件名后的部分 */
function deadDirFingerprint(url: string): string {
  const idx = url.lastIndexOf('/');
  return idx === -1 ? '' : url.slice(0, idx + 1);
}

/** 轻量探测分片是否仍存在（Range 0-0）；dead=上游明确 404/403/410 */
async function probeSegmentAlive(target: URL): Promise<'alive' | 'dead'> {
  try {
    const res = await fetchUpstream(target, { Range: 'bytes=0-0' }, 10_000);
    try {
      await res.body?.cancel();
    } catch {
      // ignore
    }
    // 200/206 = 存在；404/403/410 = 明确失效；5xx/其它 = 不确定，保守视为存在
    if (res.status === 404 || res.status === 403 || res.status === 410) return 'dead';
    return 'alive';
  } catch {
    // 网络失败不确定，保守视为存在
    return 'alive';
  }
}

/**
 * 死链目录剔除：上游列表有时混入「整目录失效」的分片组（换源残留/广告目录，
 * 实测 bfzy 某集正片 234 段 + 失效目录 1100 段，全 404）。这些分片播放必卡
 * （播放器对 404 反复重试）。按目录分组后抽样探测，整目录全 404 则整体剔除。
 * 全部目录都死时保守返回原文（可能上游整体不可用或拒绝 Range 探测）。
 */
export async function purgeDeadSegments(
  m3u8Text: string,
  playlistUrl: string
): Promise<string> {
  if (!m3u8Text || m3u8Text.includes('#EXT-X-STREAM-INF')) return m3u8Text;
  const lines = m3u8Text.split(/\r?\n/);
  const segIdx: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (t !== '' && !t.startsWith('#')) segIdx.push(i);
  }
  if (segIdx.length < 10) return m3u8Text;

  // 目录分组
  const groups = new Map<string, number[]>();
  for (const i of segIdx) {
    const fp = deadDirFingerprint(lines[i].trim());
    const arr = groups.get(fp);
    if (arr) arr.push(i);
    else groups.set(fp, [i]);
  }
  if (groups.size <= 1) return m3u8Text;

  // 每个目录抽样探测（首/中/尾 3 个）；整目录全 dead 才剔除
  const deadDirs = new Set<string>();
  await Promise.all(
    Array.from(groups.entries()).map(async ([fp, indices]) => {
      const samples = Array.from(
        new Set<number>([
          indices[0],
          indices[Math.floor(indices.length / 2)],
          indices[indices.length - 1],
        ])
      );
      let deadCount = 0;
      let probed = 0;
      for (const idx of samples) {
        try {
          const abs = new URL(lines[idx].trim(), playlistUrl).toString();
          const target = parseSafeUrl(abs);
          if (!target) return;
          probed++;
          if ((await probeSegmentAlive(target)) === 'dead') deadCount++;
        } catch {
          return; // 无法解析的行不参与判定
        }
      }
      if (probed > 0 && deadCount === probed) deadDirs.add(fp);
    })
  );

  // 全部目录都死：上游可能整体拒绝探测，保守不动
  if (deadDirs.size === 0 || deadDirs.size === groups.size) return m3u8Text;

  // 删除死目录分片行 + 其上方的伴随标签行（#EXTINF 等）
  const drop = new Set<number>();
  for (const i of segIdx) {
    if (deadDirs.has(deadDirFingerprint(lines[i].trim()))) {
      drop.add(i);
      let j = i - 1;
      while (j >= 0) {
        const t = lines[j].trim();
        if (t === '' || isSegmentLine(t) || t.includes('#EXT-X-DISCONTINUITY')) break;
        drop.add(j);
        j--;
      }
    }
  }
  const out = lines.filter((_, i) => !drop.has(i));
  console.log(
    `[video-cache] 死链目录剔除: 剔除 ${deadDirs.size} 个目录 / ${drop.size} 行`
  );
  return out.join('\n');
}

/* ---------------- 存储键 ---------------- */

export async function episodeHash(episodeUrl: string): Promise<string> {
  return sha256Hex(episodeUrl);
}

export function playlistKey(epHash: string): string {
  return `v/${epHash}/playlist.m3u8`;
}

export async function segmentKey(epHash: string, segmentUrl: string): Promise<string> {
  return `v/${epHash}/s/${await sha256Hex(segmentUrl)}`;
}

/**
 * 子播放列表（多码率 master 引用的媒体列表）缓存键。
 * 改写文本内嵌了所属集的 epHash，因此键只需按子列表地址区分；
 * 键内含过滤算法版本，算法升级自动失效。
 */
export async function subPlaylistKey(subUrl: string): Promise<string> {
  return `v/sub/${FILTER_ALGO_VERSION}/${await sha256Hex(subUrl)}`;
}

/* ---------------- m3u8 改写 ---------------- */

const PLAYLIST_PATTERN = /\.m3u8(\?|$)/i;

export function isPlaylistUrl(url: string): boolean {
  return PLAYLIST_PATTERN.test(url);
}

/** 生成本站代理地址：u=目标绝对地址，ep=所属集哈希，v=过滤算法版本（缓存失效用） */
export function buildProxyUrl(target: string, epHash: string): string {
  return `/api/video-cache?u=${toBase64Url(target)}&ep=${epHash}&v=${FILTER_ALGO_VERSION}`;
}

interface RewriteResult {
  text: string;
  /** 分片（含子播放列表）的绝对地址，按出现顺序 */
  refs: string[];
}

/**
 * 将 m3u8 内的引用地址（分片 / 密钥 / 子播放列表）解析为绝对地址后改写为本站代理地址。
 */
export function rewritePlaylist(
  text: string,
  playlistUrl: string,
  epHash: string
): RewriteResult {
  // 先过滤广告分片（独立目录式 / DISCONTINUITY 短块式），再改写地址。
  // 失败不影响原流程：过滤函数内部保证幂等与原样返回。
  try {
    text = filterM3u8Ads(text);
  } catch {
    // 过滤异常时保留原列表
  }
  const refs: string[] = [];
  const lines = text.split(/\r?\n/);
  const out = lines.map((line) => {
    const trimmed = line.trim();

    // 属性行中的 URI="..."（#EXT-X-KEY / #EXT-X-MAP / #EXT-X-MEDIA 等）
    if (trimmed.startsWith('#') && trimmed.includes('URI=')) {
      return trimmed.replace(/URI="([^"]+)"/g, (_m, uri: string) => {
        try {
          const abs = new URL(uri, playlistUrl).toString();
          return `URI="${buildProxyUrl(abs, epHash)}"`;
        } catch {
          return `URI="${uri}"`;
        }
      });
    }

    if (trimmed.startsWith('#') || trimmed === '') return line;

    // 分片或子播放列表
    try {
      const abs = new URL(trimmed, playlistUrl).toString();
      refs.push(abs);
      return buildProxyUrl(abs, epHash);
    } catch {
      return line;
    }
  });
  return { text: out.join('\n'), refs };
}

/* ---------------- 播放列表读写 ---------------- */

export interface PlaylistInfo {
  epHash: string;
  text: string;
  refs: string[];
  fromCache: boolean;
  metadata: Record<string, string>;
}

/** 归属信息：用于按「影片」聚合展示缓存列表 */
export interface EpisodeMeta {
  source?: string;
  vid?: string;
  epIndex?: number;
  epTotal?: number;
}

/** 组装播放列表的自定义元数据（播放列表本身很小，重复写入代价可接受） */
function buildPlaylistMetadata(
  episodeUrl: string,
  title: string,
  extra: EpisodeMeta | undefined,
  prev: Record<string, string> | undefined,
  bytes: string
): Record<string, string> {
  return {
    src: episodeUrl.slice(0, 512),
    title: (title || prev?.title || '').slice(0, 200),
    count: prev?.count ?? '0',
    lastAccess: prev?.lastAccess ?? String(Date.now()),
    bytes,
    // 归属信息：优先用本次传入，其次沿用已有值
    source: (extra?.source ?? prev?.source ?? '').slice(0, 100),
    vid: (extra?.vid ?? prev?.vid ?? '').slice(0, 100),
    epIndex: String(extra?.epIndex ?? (prev?.epIndex ? Number(prev.epIndex) : -1)),
    epTotal: String(extra?.epTotal ?? (prev?.epTotal ? Number(prev.epTotal) : 0)),
  };
}

/** 取已改写的播放列表：命中缓存直接返回；否则回源、改写并写入缓存 */
export async function getOrCreatePlaylist(
  episodeUrl: string,
  title?: string,
  extra?: EpisodeMeta
): Promise<PlaylistInfo> {
  const bucket = getVideoCacheBucket();
  if (!bucket) throw new Error('VIDEO_CACHE 未绑定');

  const epHash = await episodeHash(episodeUrl);
  const key = playlistKey(epHash);

  const cached = await bucket.get(key);
  if (cached) {
    const text = await cached.text();
    const prev = cached.customMetadata ?? {};
    // 补齐/更新归属信息（例如缓存在旧版本创建的、或首次缓存时未带片名）
    if (
      (extra?.source && extra.source !== prev.source) ||
      (extra?.vid && extra.vid !== prev.vid) ||
      (extra?.epIndex != null && String(extra.epIndex) !== prev.epIndex) ||
      (title && title !== prev.title)
    ) {
      await bucket.put(key, text, {
        customMetadata: buildPlaylistMetadata(
          episodeUrl,
          title ?? '',
          extra,
          prev,
          prev.bytes ?? '0'
        ),
      });
    }
    return {
      epHash,
      text,
      refs: parseRefsFromRewritten(text),
      fromCache: true,
      metadata: cached.customMetadata ?? {},
    };
  }

  const target = parseSafeUrl(episodeUrl);
  if (!target) throw new Error('非法的播放地址');

  const res = await fetchUpstream(target);
  if (!res.ok) throw new Error(`回源播放列表失败: ${res.status}`);

  const original = await res.text();
  // 死链目录剔除后再改写（上游列表可能混入整目录 404 的失效分片）
  const cleaned = await purgeDeadSegments(original, episodeUrl);
  const { text, refs } = rewritePlaylist(cleaned, episodeUrl, epHash);
  await bucket.put(key, text, {
    customMetadata: buildPlaylistMetadata(episodeUrl, title ?? '', extra, undefined, '0'),
  });

  return { epHash, text, refs, fromCache: false, metadata: {} };
}

/** 从已改写的播放列表里还原引用的原始绝对地址 */
function parseRefsFromRewritten(text: string): string[] {
  const refs: string[] = [];
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('#') || trimmed === '') continue;
    const m = /[?&]u=([A-Za-z0-9_-]+)/.exec(trimmed);
    if (m) {
      try {
        refs.push(fromBase64Url(m[1]));
      } catch {
        // ignore
      }
    }
  }
  return refs;
}

/* ---------------- 整集缓存（分批） ---------------- */

export interface CacheBatchResult {
  epHash: string;
  /** 该集引用总数（含子播放列表时以顶级列表为准） */
  total: number;
  /** 本次处理后应请求的下一批起始下标 */
  nextOffset: number;
  cachedNow: number;
  skipped: number;
  bytesAdded: number;
  done: boolean;
}

/**
 * 解析出真正需要缓存的分片地址。
 * 顶级列表可能是多码率 master（引用的是子播放列表），需下钻一层取得分片；
 * 多码率只跟踪第一路，避免整集缓存体积失控。
 */
export async function resolveSegments(epHash: string, refs: string[]): Promise<string[]> {
  const segments: string[] = [];
  let followed = false;
  for (const ref of refs) {
    if (!isPlaylistUrl(ref)) {
      segments.push(ref);
      continue;
    }
    if (followed) continue;
    followed = true;
    try {
      const target = parseSafeUrl(ref);
      if (!target) continue;
      const res = await fetchUpstream(target);
      if (!res.ok) continue;
      const { refs: subRefs } = rewritePlaylist(await res.text(), ref, epHash);
      for (const s of subRefs) {
        if (!isPlaylistUrl(s)) segments.push(s);
      }
    } catch (err) {
      console.error('[video-cache] 解析子播放列表失败:', ref, err);
    }
  }
  return segments;
}

/**
 * 缓存一批分片。前端按 nextOffset 循环调用直到 done。
 * 已存在的分片会跳过（head 检查），因此重复调用是安全的，可用于「后续补全缓存」。
 */
export async function cacheSegmentBatch(
  episodeUrl: string,
  offset: number,
  title?: string,
  extra?: EpisodeMeta
): Promise<CacheBatchResult> {
  const bucket = getVideoCacheBucket();
  if (!bucket) throw new Error('VIDEO_CACHE 未绑定');

  const { epHash, refs } = await getOrCreatePlaylist(episodeUrl, title, extra);
  const segments = await resolveSegments(epHash, refs);
  return cacheSegmentsByList(bucket, epHash, segments, offset, episodeUrl, title, extra);
}

/**
 * 对已解析的分片列表缓存一批（供批量接口与自动缓存复用；自动缓存整集时
 * 只解析一次播放列表，逐批循环调用本函数，避免每批重复回源子列表）。
 */
export async function cacheSegmentsByList(
  bucket: R2BucketLike,
  epHash: string,
  segments: string[],
  offset: number,
  episodeUrl: string,
  title?: string,
  extra?: EpisodeMeta
): Promise<CacheBatchResult> {
  const batch = segments.slice(offset, offset + CACHE_BATCH_SIZE);

  let cachedNow = 0;
  let skipped = 0;
  let bytesAdded = 0;

  // 先过一遍已缓存判断（head 很快），未缓存的分片并行下载（3 分片 × 6 Range 连接）
  const pending: string[] = [];
  for (const ref of batch) {
    const key = await segmentKey(epHash, ref);
    // 已缓存则跳过（支持断点续传与后续补全）
    const existing = await bucket.head(key);
    if (existing) {
      skipped++;
      continue;
    }
    pending.push(ref);
  }

  await mapWithConcurrency(pending, 3, async (ref) => {
    try {
      const target = parseSafeUrl(ref);
      if (!target) return;

      const key = await segmentKey(epHash, ref);
      let buf: ArrayBuffer | null = null;
      let ct = 'video/mp2t';

      // 并行分段下载优先（多 Range 连接绕开上游单连接限速），失败回退单连接
      const fetched = await fetchSegmentBuffer(target);
      if (fetched && fetched.buf.byteLength > 0) {
        buf = fetched.buf;
        ct = fetched.contentType;
      } else {
        const res = await fetchUpstream(target);
        if (!res.ok) return;
        // 超大对象不缓存（如 EXT-X-MAP 指向的整段 mp4 可达上百 MB），否则 Worker 内存溢出；
        // 这类资源播放时仍由代理流式透传。
        const declared = Number(res.headers.get('content-length') || 0);
        if (declared > MAX_SEGMENT_BYTES) return;
        buf = await res.arrayBuffer();
        ct = res.headers.get('content-type') || 'video/mp2t';
      }

      if (!buf || buf.byteLength === 0 || buf.byteLength > MAX_SEGMENT_BYTES) return;

      await bucket.put(key, buf, {
        customMetadata: {
          src: ref.slice(0, 512),
          ct,
        },
      });
      cachedNow++;
      bytesAdded += buf.byteLength;
    } catch (err) {
      console.error('[video-cache] 分片缓存失败:', ref, err);
    }
  });

  // 更新本集累计字节与归属信息（播放列表很小，重写代价可接受）
  const plKey = playlistKey(epHash);
  const pl = await bucket.get(plKey);
  if (pl) {
    const prev = pl.customMetadata ?? {};
    const prevBytes = Number(prev.bytes ?? '0') || 0;
    await bucket.put(plKey, await pl.text(), {
      customMetadata: buildPlaylistMetadata(
        episodeUrl,
        title ?? '',
        extra,
        prev,
        String(prevBytes + bytesAdded)
      ),
    });
  }
  // 同步运行时容量账本（批量写入也计入，账本保持磁盘真值）
  if (bytesAdded > 0) {
    await getVideoRuntime().addSize(epHash, bytesAdded).catch(() => undefined);
  }

  const nextOffset = offset + batch.length;
  return {
    epHash,
    total: segments.length,
    nextOffset,
    cachedNow,
    skipped,
    bytesAdded,
    done: nextOffset >= segments.length,
  };
}

/* ---------------- 状态与统计 ---------------- */

export interface EpisodeStatus {
  available: boolean;
  epHash: string;
  cached: boolean;
  segmentsTotal: number;
  bytes: number;
  title: string;
}

export async function getEpisodeStatus(episodeUrl: string): Promise<EpisodeStatus> {
  const bucket = getVideoCacheBucket();
  if (!bucket) {
    return { available: false, epHash: '', cached: false, segmentsTotal: 0, bytes: 0, title: '' };
  }
  const epHash = await episodeHash(episodeUrl);
  const pl = await bucket.get(playlistKey(epHash));
  if (!pl) {
    return { available: true, epHash, cached: false, segmentsTotal: 0, bytes: 0, title: '' };
  }
  const text = await pl.text();
  const bytes = Number(pl.customMetadata?.bytes ?? '0') || 0;
  return {
    available: true,
    epHash,
    cached: bytes > 0,
    segmentsTotal: parseRefsFromRewritten(text).length,
    bytes,
    title: pl.customMetadata?.title ?? '',
  };
}

export interface EpisodeEntry {
  epHash: string;
  src: string;
  title: string;
  bytes: number;
  count: number;
  lastAccess: number;
  /** 归属影片（用于聚合展示，旧数据可能为空） */
  source: string;
  vid: string;
  /** 集号（0 基，-1 表示未知） */
  epIndex: number;
  /** 该影片总集数（0 表示未知） */
  epTotal: number;
  /** 无播放列表的残留目录（旧版本数据/删除中断），仅可整体清理 */
  orphan?: boolean;
}

/** 列出所有已缓存的集（读各集播放列表元数据）；可注入 bucket 供淘汰/测试复用 */
export async function listEpisodes(bucketArg?: R2BucketLike): Promise<EpisodeEntry[]> {
  const bucket = bucketArg ?? getVideoCacheBucket();
  if (!bucket) return [];

  // 磁盘对账（仅本地存储、每进程一次）：旧版本写入的数据没有运行时账本，
  // 扫描磁盘把每集真实占用写入账本，作为统计与淘汰的权威依据
  if (!ledgerReconciled) {
    ledgerReconciled = true;
    try {
      const hasR2 = !!getCloudflareContext()?.env?.VIDEO_CACHE;
      if (!hasR2) {
        runInBackground(
          (async () => {
            const runtime = getVideoRuntime();
            const diskSizes = await reconcileLocalVideoCache();
            for (const [hash, bytes] of Object.entries(diskSizes)) {
              if (!(bytes > (await runtime.getSize(hash)))) {
                continue;
              }
              await runtime.setSize(hash, bytes);
            }
          })()
        );
      }
    } catch {
      // ignore
    }
  }

  const prefixes: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await bucket.list(
      cursor
        ? { prefix: 'v/', delimiter: '/', limit: 1000, cursor }
        : { prefix: 'v/', delimiter: '/', limit: 1000 }
    );
    prefixes.push(...(page.delimitedPrefixes ?? []));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);

  const entries: EpisodeEntry[] = [];
  // 孤儿目录（无播放列表的残留数据）：同样列出，供统计口径一致与 UI 一键清理
  const orphanHashes: string[] = [];
  for (const prefix of prefixes) {
    const epHash = prefix.replace(/^v\//, '').replace(/\/$/, '');
    if (!epHash) continue;
    try {
      const pl = await bucket.get(playlistKey(epHash));
      if (!pl) {
        orphanHashes.push(epHash);
        continue;
      }
      const meta = pl.customMetadata ?? {};
      entries.push({
        epHash,
        src: meta.src ?? '',
        title: meta.title ?? '',
        bytes: Number(meta.bytes ?? '0') || 0,
        count: Number(meta.count ?? '0') || 0,
        lastAccess: Number(meta.lastAccess ?? '0') || 0,
        source: meta.source ?? '',
        vid: meta.vid ?? '',
        epIndex: meta.epIndex != null ? Number(meta.epIndex) : -1,
        epTotal: meta.epTotal != null ? Number(meta.epTotal) : 0,
      });
    } catch (err) {
      console.error('[video-cache] 读取集信息失败:', epHash, err);
    }
  }
  // 孤儿条目：无 src/播放列表，字节取运行时账本（含磁盘对账值）
  if (orphanHashes.length > 0) {
    try {
      const sizes = await getVideoRuntime().getAllSizes();
      for (const epHash of orphanHashes) {
        entries.push({
          epHash,
          src: '',
          title: '',
          bytes: sizes[epHash] || 0,
          count: 0,
          lastAccess: 0,
          source: '',
          vid: '',
          epIndex: -1,
          epTotal: 0,
          orphan: true,
        });
      }
    } catch {
      // 账本不可用时跳过孤儿条目
    }
  }
  // 合并运行时账本：账本反映磁盘真实占用（实时/预取/批量写入 + 对账），
  // 元数据只覆盖批量写入，以账本为准（无账本的环境回退元数据）
  try {
    const sizes = await getVideoRuntime().getAllSizes();
    for (const entry of entries) {
      const ledger = sizes[entry.epHash];
      if (ledger > entry.bytes) entry.bytes = ledger;
    }
  } catch {
    // ignore
  }
  return entries.sort((a, b) => b.lastAccess - a.lastAccess);
}

export interface VideoCacheStats {
  available: boolean;
  episodes: number;
  bytes: number;
}

export async function getVideoCacheStats(): Promise<VideoCacheStats> {
  const bucket = getVideoCacheBucket();
  if (!bucket) return { available: false, episodes: 0, bytes: 0 };
  const entries = await listEpisodes();
  // 合并运行时容量账本：批量写入记在播放列表元数据，实时/预取写入记在账本，
  // 两者不相交，相加才是真实占用；账本中存在但无播放列表的集（换源分片目录）也要计入
  const byHash = new Map(entries.map((e) => [e.epHash, e]));
  let runtimeOnly = 0;
  try {
    const sizes = await getVideoRuntime().getAllSizes();
    for (const [hash, size] of Object.entries(sizes)) {
      if (!(size > 0)) continue;
      const entry = byHash.get(hash);
      if (entry) {
        // 孤儿条目的 bytes 已取账本值，不再叠加；正常集两者不相交（元数据 vs 账本）相加
        if (!entry.orphan) entry.bytes += size;
      } else {
        runtimeOnly += size;
      }
    }
  } catch {
    // ignore
  }
  return {
    available: true,
    episodes: entries.length,
    bytes: entries.reduce((sum, e) => sum + e.bytes, 0) + runtimeOnly,
  };
}

/* ---------------- 删除与容量淘汰 ---------------- */

async function listKeysUnderPrefix(bucket: R2BucketLike, prefix: string): Promise<string[]> {
  const keys: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await bucket.list(
      cursor ? { prefix, limit: 1000, cursor } : { prefix, limit: 1000 }
    );
    keys.push(...(page.objects ?? []).map((o) => o.key));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return keys;
}

/** 删除一集；遇子请求上限时保留已完成部分并返回 complete=false */
async function deleteEpisodeByHash(
  bucket: R2BucketLike,
  epHash: string
): Promise<{ deleted: number; complete: boolean }> {
  const keys = await listKeysUnderPrefix(bucket, `v/${epHash}/`);
  let deleted = 0;
  for (let i = 0; i < keys.length; i += DELETE_BATCH_SIZE) {
    const chunk = keys.slice(i, i + DELETE_BATCH_SIZE);
    try {
      await Promise.all(chunk.map((k) => bucket.delete(k)));
      deleted += chunk.length;
    } catch (err) {
      console.error('[video-cache] 删除批次失败（可能触及子请求上限）:', err);
      return { deleted, complete: false };
    }
  }
  return { deleted, complete: true };
}

export async function deleteEpisode(
  episodeUrl: string
): Promise<{ deleted: number; complete: boolean }> {
  const bucket = getVideoCacheBucket();
  if (!bucket) return { deleted: 0, complete: false };
  const epHash = await episodeHash(episodeUrl);
  const result = await deleteEpisodeByHash(bucket, epHash);
  if (result.complete) {
    await getVideoRuntime().resetSize(epHash).catch(() => undefined);
  }
  return result;
}

/** 按集哈希删除（孤儿残留目录没有播放地址，只能按哈希清理） */
export async function deleteEpisodeHash(
  epHash: string,
  bucketArg?: R2BucketLike
): Promise<{ deleted: number; complete: boolean }> {
  const bucket = bucketArg ?? getVideoCacheBucket();
  if (!bucket) return { deleted: 0, complete: false };
  if (!/^[0-9a-f]{64}$/.test(epHash)) return { deleted: 0, complete: false };
  const result = await deleteEpisodeByHash(bucket, epHash);
  if (result.complete) {
    await getVideoRuntime().resetSize(epHash).catch(() => undefined);
  }
  return result;
}

export interface EvictResult {
  limitBytes: number;
  beforeBytes: number;
  afterBytes: number;
  removedEpisodes: number;
  incomplete: boolean;
}

/**
 * 容量上限淘汰：按「最近访问时间」升序整集删除，直到总占用低于上限。
 * limitBytes <= 0 表示不限制。
 *
 * 相比旧版的两点修正：
 * - 保护活跃集：正在播放的集（运行时层 active 标记）不淘汰，避免边看边被清；
 * - 容量账本取 max(播放列表元数据, 运行时账本)：实时缓存写入的旧版不计入
 *   playlist 元数据，导致总占用被低估、淘汰不触发。
 */
export async function evictVideoCache(
  limitBytes: number,
  opts?: {
    bucket?: R2BucketLike;
    isActive?: (epHash: string) => Promise<boolean>;
    getSize?: (epHash: string) => Promise<number>;
  }
): Promise<EvictResult> {
  const empty: EvictResult = {
    limitBytes,
    beforeBytes: 0,
    afterBytes: 0,
    removedEpisodes: 0,
    incomplete: false,
  };
  const bucket = opts?.bucket ?? getVideoCacheBucket();
  if (!bucket || limitBytes <= 0) return empty;

  const runtime = getVideoRuntime();
  const isActive = opts?.isActive ?? ((h: string) => runtime.isActive(h));

  // listEpisodes 内部已合并运行时账本（账本>元数据时取账本）
  const entries = await listEpisodes(bucket);
  const beforeBytes = entries.reduce((sum, e) => sum + e.bytes, 0);
  const result: EvictResult = { ...empty, beforeBytes, afterBytes: beforeBytes };
  if (beforeBytes <= limitBytes) return result;

  // 最久未访问的先淘汰；正在播放的集跳过
  const ordered = [...entries].sort((a, b) => a.lastAccess - b.lastAccess);
  for (const entry of ordered) {
    if (result.afterBytes <= limitBytes) break;
    try {
      if (await isActive(entry.epHash)) continue;
    } catch {
      // ignore
    }
    const { complete } = await deleteEpisodeByHash(bucket, entry.epHash);
    if (!complete) {
      result.incomplete = true;
      break;
    }
    // 清零运行时账本，避免已删集的残留字节导致新写入被过早淘汰
    await runtime.resetSize(entry.epHash).catch(() => undefined);
    result.afterBytes -= entry.bytes;
    result.removedEpisodes += 1;
  }
  if (result.afterBytes > limitBytes) result.incomplete = true;
  return result;
}

/* ---------------- 播放中并行预取（重设计） ---------------- */

/**
 * 自适应并行预取。
 *
 * 旧版问题：预取窗口固定 5、索引仅存内存（重启即丢）、失败静默不可见、
 * 淘汰依据的容量/最近访问与真实播放脱节。
 * 新版：
 * - 索引双写（进程内存 L1 + Redis L2），重启后自动从 Redis 恢复；
 * - 预取窗口按上游 CDN 实测速度自适应：快源少取（省带宽），慢源多取
 *   （单连接限速时以连接数叠加吞吐）；
 * - 命中/未命中/预取成功失败全部计入运行时统计，管理端可见；
 * - 播放路径持续标记「活跃集」，容量淘汰时跳过正在观看的内容；
 * - 实时缓存写入同步累计运行时容量账本，淘汰依据不再失真。
 */

/** 基础预取窗口（快源） */
export const PREFETCH_AHEAD = 5;
/** 慢源最大预取窗口 */
export const PREFETCH_MAX_WINDOW = 12;

/** 进程内索引上限（L1，完整索引在 Redis） */
const PLAYLIST_INDEX_MAX = 64;
/** 预取写入累计到该值触发一次容量检查（用配置上限，不再硬编码） */
const EVICT_CHECK_EVERY = 40;
/** 磁盘对账标记（每进程一次） */
let ledgerReconciled = false;

/** 依据上游速度（KB/ms）计算预取窗口；null 表示尚无测速数据 */
export function prefetchWindowForSpeed(kbPerMs: number | null | undefined): number {
  if (kbPerMs == null) return PREFETCH_AHEAD;
  // 500KB/s 以上视为快源
  if (kbPerMs >= 0.5) return 4;
  // 100KB/s 以上中等
  if (kbPerMs >= 0.1) return 8;
  // 慢源（实测 fengbao14 单连接约 31KB/s）：靠并行连接数叠加吞吐
  return PREFETCH_MAX_WINDOW;
}

/** epHash → 该集分片的绝对地址（按播放列表顺序），内存 L1 */
const playlistIndex = new Map<string, string[]>();
const inflightPrefetch = new Set<string>();
let prefetchWrites = 0;

/** 记录某集的分片顺序（播放列表改写时调用；过滤掉子播放列表引用） */
export function rememberPlaylistSegments(epHash: string, refs: string[]): void {
  const segments = refs.filter((r) => !isPlaylistUrl(r));
  if (!epHash || segments.length === 0) return;
  if (playlistIndex.size >= PLAYLIST_INDEX_MAX && !playlistIndex.has(epHash)) {
    const oldest = playlistIndex.keys().next().value;
    if (oldest !== undefined) playlistIndex.delete(oldest);
  }
  playlistIndex.set(epHash, segments);
  // 双写 L2：重启/跨进程可恢复（尽力而为）
  runInBackground(
    getVideoRuntime()
      .saveIndex(epHash, segments)
      .catch(() => undefined)
  );
}

/** 内存 L1 优先，未命中回源运行时层（Redis/内存） */
async function resolveIndex(epHash: string): Promise<string[]> {
  const cached = playlistIndex.get(epHash);
  if (cached) return cached;
  try {
    const loaded = await getVideoRuntime().loadIndex(epHash);
    if (loaded && loaded.length > 0) {
      playlistIndex.set(epHash, loaded);
      return loaded;
    }
  } catch {
    // ignore
  }
  return [];
}

/** 返回当前分片之后的待预取窗口（同步，内存 L1） */
export function getNextSegmentUrls(
  epHash: string,
  currentUrl: string,
  count: number = PREFETCH_AHEAD
): string[] {
  const segments = playlistIndex.get(epHash);
  if (!segments) return [];
  const idx = segments.indexOf(currentUrl);
  if (idx === -1) return [];
  return segments.slice(idx + 1, idx + 1 + count);
}

/** 从已改写的播放列表文本还原上游分片地址（缓存命中路径拿不到原始 refs 时用） */
export function decodeRewrittenRefs(text: string): string[] {
  const urls: string[] = [];
  const re = /\/api\/video-cache\?u=([A-Za-z0-9_-]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    try {
      urls.push(fromBase64Url(m[1]));
    } catch {
      // 忽略无法解码的片段
    }
  }
  return urls;
}

/* ---- 播放路径埋点（route 调用；全部尽力而为） ---- */

/** 分片命中缓存：计数 + 活跃标记 */
export async function noteSegmentHit(epHash: string): Promise<void> {
  const runtime = getVideoRuntime();
  await Promise.allSettled([runtime.incrStat('hit'), runtime.markActive(epHash)]);
}

/** 分片回源（未命中）：计数 + 活跃标记 */
export async function noteSegmentMiss(epHash: string): Promise<void> {
  const runtime = getVideoRuntime();
  await Promise.allSettled([runtime.incrStat('miss'), runtime.markActive(epHash)]);
}

/** 播放列表访问：活跃标记（保护正在看的集不被淘汰） */
export async function notePlaylistAccess(epHash: string): Promise<void> {
  await getVideoRuntime().markActive(epHash).catch(() => undefined);
}

/** 当前分片实时落盘：累计运行时容量账本（淘汰依据不再失真） */
export async function noteSegmentCached(epHash: string, bytes: number): Promise<void> {
  await getVideoRuntime()
    .addSize(epHash, bytes)
    .catch(() => undefined);
}

/**
 * 后台并行预取当前分片之后的若干分片并落盘（async：需解析持久索引与自适应窗口）。
 * 幂等：已缓存（head 命中）或在途的自动跳过；失败计入统计。
 */
export async function scheduleSegmentPrefetch(
  bucket: R2BucketLike,
  epHash: string,
  currentUrl: string
): Promise<void> {
  const runtime = getVideoRuntime();
  const segments = await resolveIndex(epHash);
  const idx = segments.indexOf(currentUrl);
  if (idx === -1) return;

  // 自适应窗口：按该分片所属 host 的实测速度决定预取数量
  let host = '';
  try {
    host = new URL(currentUrl).hostname.toLowerCase();
  } catch {
    return;
  }
  const speed = await runtime.getHostSpeed(host).catch(() => null);
  const window = prefetchWindowForSpeed(speed);
  const targets = segments.slice(idx + 1, idx + 1 + window);

  for (const url of targets) {
    const tag = `${epHash}:${url}`;
    if (inflightPrefetch.has(tag)) continue;
    inflightPrefetch.add(tag);
    runInBackground(
      (async () => {
        const started = Date.now();
        try {
          const key = await segmentKey(epHash, url);
          if (await bucket.head(key)) {
            await runtime.incrStat('prefetch_skip');
            return;
          }
          const target = parseSafeUrl(url);
          if (!target) return;
          // 并行分段下载优先（多 Range 连接叠加吞吐），失败回退单连接
          let buf: ArrayBuffer | null = null;
          let ct = 'video/mp2t';
          const fetched = await fetchSegmentBuffer(target);
          if (fetched && fetched.buf.byteLength > 0) {
            buf = fetched.buf;
            ct = fetched.contentType;
          } else {
            const res = await fetchUpstream(target);
            if (!res.ok || !res.body) {
              await runtime.incrStat('prefetch_fail');
              return;
            }
            const declared = Number(res.headers.get('content-length') || 0);
            if (declared > MAX_SEGMENT_BYTES) return;
            buf = await res.arrayBuffer();
            ct = res.headers.get('content-type') || 'video/mp2t';
          }
          if (!buf || buf.byteLength === 0 || buf.byteLength > MAX_SEGMENT_BYTES) return;
          await bucket.put(key, buf, {
            customMetadata: {
              src: url.slice(0, 512),
              ct,
            },
          });
          // 测速（EMA）+ 容量账本 + 活跃标记
          const elapsedMs = Math.max(1, Date.now() - started);
          await Promise.allSettled([
            runtime.recordHostSpeed(host, buf.byteLength / 1024 / elapsedMs),
            runtime.addSize(epHash, buf.byteLength),
            runtime.incrStat('prefetch_ok'),
            runtime.markActive(epHash),
          ]);
          // 周期性容量检查：用管理配置的上限（0 = 不限制）
          if (++prefetchWrites % EVICT_CHECK_EVERY === 0) {
            const limitGB = await readVideoCacheLimitGB();
            if (limitGB > 0) {
              await evictVideoCache(limitGB * 1024 * 1024 * 1024);
            }
          }
        } catch {
          await runtime.incrStat('prefetch_fail').catch(() => undefined);
        } finally {
          inflightPrefetch.delete(tag);
        }
      })()
    );
  }
}

/** 读取管理配置中的缓存容量上限（GB）；失败回退默认值 */
export async function readVideoCacheLimitGB(): Promise<number> {
  try {
    const config = await getConfig();
    const configured = Number(config?.SiteConfig?.VideoCacheLimitGB);
    return Number.isFinite(configured) ? configured : DEFAULT_VIDEO_CACHE_LIMIT_GB;
  } catch (err) {
    console.error('[video-cache] 读取缓存上限失败，使用默认值:', err);
    return DEFAULT_VIDEO_CACHE_LIMIT_GB;
  }
}
