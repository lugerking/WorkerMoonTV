/* eslint-disable @typescript-eslint/no-explicit-any, no-console */

/**
 * 视频缓存运行时状态层（重设计核心）。
 *
 * 把「运行时状态」与「内容存储」解耦：
 * - 分片顺序索引（重启不丢、跨进程共享）
 * - 活跃集标记（正在播放的集，淘汰时保护）
 * - 精确容量账本（实时缓存写入即时累计，淘汰依据不再失真）
 * - 命中/预取统计（可观测性）
 * - 上游 CDN 测速（自适应预取窗口依据）
 *
 * 存储后端：
 * - 自托管（REDIS_URL 可用）→ Redis，重启不丢、跨进程共享；
 * - 无 Redis（Workers 部署）→ 进程内存，行为与旧版一致。
 *
 * 全部方法尽力而为（best-effort）：任何失败静默降级，绝不阻塞播放主链路。
 */

const INDEX_TTL_SECONDS = 7 * 24 * 3600; // 分片索引保留 7 天
const ACTIVE_TTL_SECONDS = 600; // 播放会话 10 分钟滚动续期

/** 自动缓存队列任务（服务重启后可恢复） */
export interface AutoQueueJob {
  epHash: string;
  url: string;
  title?: string;
  extra?: {
    source?: string;
    vid?: string;
    epIndex?: number;
    epTotal?: number;
  };
}

export interface VideoRuntimeStore {
  /** 记录某集的分片顺序（覆盖写） */
  saveIndex(epHash: string, segments: string[]): Promise<void>;
  /** 读取分片顺序；无则返回 null */
  loadIndex(epHash: string): Promise<string[] | null>;
  /** 标记活跃集（滚动 TTL） */
  markActive(epHash: string): Promise<void>;
  /** 是否处于活跃播放窗口内 */
  isActive(epHash: string): Promise<boolean>;
  /** 容量账本：累计某集实际落盘字节 */
  addSize(epHash: string, bytes: number): Promise<void>;
  getSize(epHash: string): Promise<number>;
  /** 全部集的容量账本（供统计合并） */
  getAllSizes(): Promise<Record<string, number>>;
  /** 直接设置某集账本（磁盘对账用） */
  setSize(epHash: string, bytes: number): Promise<void>;
  /** 清零某集账本（整集删除时调用） */
  resetSize(epHash: string): Promise<void>;
  /** 统计计数 */
  incrStat(field: string, by?: number): Promise<void>;
  getStats(): Promise<Record<string, number>>;
  /** 上游测速（KB/ms 的 EMA） */
  recordHostSpeed(host: string, kbPerMs: number): Promise<void>;
  getHostSpeed(host: string): Promise<number | null>;
  /** 自动缓存队列持久化（重启恢复） */
  saveAutoQueue(jobs: AutoQueueJob[]): Promise<void>;
  loadAutoQueue(): Promise<AutoQueueJob[] | null>;
  saveCancelledHashes(hashes: string[]): Promise<void>;
  loadCancelledHashes(): Promise<string[]>;
  /** 后端类型（'redis' | 'memory'） */
  readonly backend: 'redis' | 'memory';
}

/* ---------------- 内存实现（降级 & 无 Redis 环境） ---------------- */

interface MemoryEntry<T> {
  value: T;
  expiresAt: number;
}

class MemoryRuntimeStore implements VideoRuntimeStore {
  readonly backend = 'memory' as const;
  private indexes = new Map<string, MemoryEntry<string[]>>();
  private active = new Map<string, number>();
  private sizes = new Map<string, number>();
  private stats = new Map<string, number>();
  private hosts = new Map<string, number>();
  private autoQueue: AutoQueueJob[] | null = null;
  private cancelled: string[] = [];

  private sweepExpired() {
    const now = Date.now();
    this.indexes.forEach((v, k) => {
      if (v.expiresAt < now) this.indexes.delete(k);
    });
    this.active.forEach((t, k) => {
      if (t < now) this.active.delete(k);
    });
  }

  async saveIndex(epHash: string, segments: string[]): Promise<void> {
    this.indexes.set(epHash, { value: segments, expiresAt: Date.now() + INDEX_TTL_SECONDS * 1000 });
  }

  async loadIndex(epHash: string): Promise<string[] | null> {
    this.sweepExpired();
    const entry = this.indexes.get(epHash);
    return entry ? entry.value : null;
  }

  async markActive(epHash: string): Promise<void> {
    this.active.set(epHash, Date.now() + ACTIVE_TTL_SECONDS * 1000);
  }

  async isActive(epHash: string): Promise<boolean> {
    this.sweepExpired();
    return this.active.has(epHash);
  }

  async addSize(epHash: string, bytes: number): Promise<void> {
    this.sizes.set(epHash, (this.sizes.get(epHash) ?? 0) + bytes);
  }

  async getSize(epHash: string): Promise<number> {
    return this.sizes.get(epHash) ?? 0;
  }

  async getAllSizes(): Promise<Record<string, number>> {
    return Object.fromEntries(this.sizes);
  }

  async setSize(epHash: string, bytes: number): Promise<void> {
    this.sizes.set(epHash, bytes);
  }

  async resetSize(epHash: string): Promise<void> {
    this.sizes.delete(epHash);
  }

  async incrStat(field: string, by = 1): Promise<void> {
    this.stats.set(field, (this.stats.get(field) ?? 0) + by);
  }

  async getStats(): Promise<Record<string, number>> {
    return Object.fromEntries(this.stats);
  }

  async recordHostSpeed(host: string, kbPerMs: number): Promise<void> {
    const prev = this.hosts.get(host);
    this.hosts.set(host, prev === undefined ? kbPerMs : prev * 0.7 + kbPerMs * 0.3);
  }

  async getHostSpeed(host: string): Promise<number | null> {
    return this.hosts.get(host) ?? null;
  }

  async saveAutoQueue(jobs: AutoQueueJob[]): Promise<void> {
    this.autoQueue = jobs;
  }

  async loadAutoQueue(): Promise<AutoQueueJob[] | null> {
    return this.autoQueue;
  }

  async saveCancelledHashes(hashes: string[]): Promise<void> {
    this.cancelled = hashes;
  }

  async loadCancelledHashes(): Promise<string[]> {
    return this.cancelled;
  }
}

/* ---------------- Redis 实现 ---------------- */

class RedisRuntimeStore implements VideoRuntimeStore {
  readonly backend = 'redis' as const;
  constructor(private client: any) {}

  private idxKey(epHash: string) {
    return `vc:idx:${epHash}`;
  }

  async saveIndex(epHash: string, segments: string[]): Promise<void> {
    await this.client.set(this.idxKey(epHash), JSON.stringify(segments), {
      EX: INDEX_TTL_SECONDS,
    });
  }

  async loadIndex(epHash: string): Promise<string[] | null> {
    const raw = await this.client.get(this.idxKey(epHash));
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  async markActive(epHash: string): Promise<void> {
    await this.client.set(`vc:active:${epHash}`, '1', { EX: ACTIVE_TTL_SECONDS });
  }

  async isActive(epHash: string): Promise<boolean> {
    return (await this.client.get(`vc:active:${epHash}`)) != null;
  }

  async addSize(epHash: string, bytes: number): Promise<void> {
    await this.client.hIncrBy('vc:size', epHash, bytes);
  }

  async getSize(epHash: string): Promise<number> {
    return Number((await this.client.hGet('vc:size', epHash)) ?? 0);
  }

  async getAllSizes(): Promise<Record<string, number>> {
    const raw = (await this.client.hGetAll('vc:size')) ?? {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(raw)) out[k] = Number(v) || 0;
    return out;
  }

  async setSize(epHash: string, bytes: number): Promise<void> {
    await this.client.hSet('vc:size', epHash, bytes);
  }

  async resetSize(epHash: string): Promise<void> {
    await this.client.hDel('vc:size', epHash);
  }

  async incrStat(field: string, by = 1): Promise<void> {
    await this.client.hIncrBy('vc:stats', field, by);
  }

  async getStats(): Promise<Record<string, number>> {
    const raw = (await this.client.hGetAll('vc:stats')) ?? {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(raw)) out[k] = Number(v) || 0;
    return out;
  }

  async recordHostSpeed(host: string, kbPerMs: number): Promise<void> {
    const prev = Number((await this.client.hGet('vc:hosts', host)) ?? 0);
    const next = prev > 0 ? prev * 0.7 + kbPerMs * 0.3 : kbPerMs;
    await this.client.hSet('vc:hosts', host, next);
  }

  async getHostSpeed(host: string): Promise<number | null> {
    const v = Number((await this.client.hGet('vc:hosts', host)) ?? 0);
    return v > 0 ? v : null;
  }

  async saveAutoQueue(jobs: AutoQueueJob[]): Promise<void> {
    if (jobs.length === 0) {
      await this.client.del('vc:autoq');
      return;
    }
    await this.client.set('vc:autoq', JSON.stringify(jobs), { EX: 7 * 24 * 3600 });
  }

  async loadAutoQueue(): Promise<AutoQueueJob[] | null> {
    const raw = await this.client.get('vc:autoq');
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  async saveCancelledHashes(hashes: string[]): Promise<void> {
    if (hashes.length === 0) {
      await this.client.del('vc:cancel');
      return;
    }
    await this.client.set('vc:cancel', JSON.stringify(hashes), { EX: 24 * 3600 });
  }

  async loadCancelledHashes(): Promise<string[]> {
    const raw = await this.client.get('vc:cancel');
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
}

/* ---------------- 单例获取（失败降级内存并锁定，避免反复尝试连接） ---------------- */

const GLOBAL_KEY = Symbol.for('__MOONTV_VIDEO_RUNTIME_STORE__');

export function getVideoRuntime(): VideoRuntimeStore {
  let store: VideoRuntimeStore | undefined = (global as any)[GLOBAL_KEY];
  if (store) return store;

  try {
    // 仅在显式声明 Redis 存储时尝试 Redis，其余环境直接内存
    if (process.env.NEXT_PUBLIC_STORAGE_TYPE === 'redis' && process.env.REDIS_URL) {
      // 延迟 import：避免非 redis 环境加载 redis 依赖
      const { getRedisClient } = require('./redis.db') as {
        getRedisClient: () => any;
      };
      store = new RedisRuntimeStore(getRedisClient());
      console.log('[video-cache] 运行时状态层: Redis');
    } else {
      store = new MemoryRuntimeStore();
    }
  } catch (err) {
    console.warn('[video-cache] 运行时状态层初始化失败，降级内存:', (err as Error).message);
    store = new MemoryRuntimeStore();
  }

  (global as any)[GLOBAL_KEY] = store;
  return store;
}

/** 供管理端展示的运行时快照 */
export async function getRuntimeSnapshot(): Promise<{
  backend: 'redis' | 'memory';
  stats: Record<string, number>;
}> {
  const store = getVideoRuntime();
  return { backend: store.backend, stats: await store.getStats() };
}
