import { NextResponse } from 'next/server';

import {
  decodeRewrittenRefs,
  episodeHash,
  fetchSegmentBuffer,
  fetchUpstream,
  fromBase64Url,
  getVideoCacheBucket,
  isPlaylistUrl,
  MAX_SEGMENT_BYTES,
  notePlaylistAccess,
  noteSegmentCached,
  noteSegmentHit,
  noteSegmentMiss,
  parseSafeUrl,
  playlistKey,
  purgeDeadSegments,
  rememberPlaylistSegments,
  rewritePlaylist,
  runInBackground,
  scheduleSegmentPrefetch,
  segmentKey,
  subPlaylistKey,
  FILTER_ALGO_VERSION,
} from '@/lib/video-cache';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 单个对象流式转发的上限（64MB）：超过则直接拒绝，避免拖垮 Worker 实例 */
const MAX_STREAM_BYTES = 64 * 1024 * 1024;

function corsHeaders(contentType: string): Headers {
  const headers = new Headers();
  headers.set('Content-Type', contentType);
  headers.set('Access-Control-Allow-Origin', '*');
  headers.set('Cache-Control', 'public, max-age=31536000, s-maxage=31536000');
  return headers;
}

/**
 * 视频缓存代理（公开，供播放器拉取）。
 * - u: 目标绝对地址（base64url）
 * - ep: 所属集的哈希（改写后的播放列表会带上；缺省时按自身地址计算）
 *
 * 播放列表：仅顶级列表参与缓存（命中直接返回，否则回源改写后写入，体积极小）；
 *   多码率 master 的子列表按「子列表地址」独立缓存（键含过滤版本，6 小时过期），
 *   命中后跳过上游往返；改写时记录分片顺序索引（内存 L1 + Redis L2 持久），供并行预取。
 * 分片：命中缓存直接返回；未缓存则整块缓冲后落盘并返回（超大对象流式透传不落盘），
 *   同时后台并行预取后续若干分片——上游 CDN 对单连接限速（实测 31KB/s < 码率），
 *   并行多连接可叠加吞吐消除卡顿。
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const encoded = searchParams.get('u');
  if (!encoded) {
    return NextResponse.json({ error: 'Missing url' }, { status: 400 });
  }

  let targetUrl: string;
  try {
    targetUrl = fromBase64Url(encoded);
  } catch {
    return NextResponse.json({ error: 'Invalid url' }, { status: 400 });
  }

  const target = parseSafeUrl(targetUrl);
  if (!target) {
    return NextResponse.json({ error: 'Blocked or invalid url' }, { status: 400 });
  }

  const bucket = getVideoCacheBucket();
  const epParam = searchParams.get('ep');

  /* ---------- 播放列表（含 master 的子列表） ---------- */
  if (isPlaylistUrl(targetUrl)) {
    const epHash = epParam && epParam.length > 0 ? epParam : await episodeHash(targetUrl);
    const isTopLevel = !epParam;
    // 活跃集标记：正在切换/加载的集同样受容量淘汰保护
    notePlaylistAccess(epHash);

    if (bucket && isTopLevel) {
      const key = playlistKey(epHash);
      const cached = await bucket.get(key);
      // 版本不匹配的旧缓存（旧算法写入）视为未命中：回源用新算法重写并写回，
      // 避免部署新过滤规则后广告随旧缓存继续出现。
      const meta = cached?.customMetadata ?? {};
      const stale = meta.ver !== String(FILTER_ALGO_VERSION);
      if (cached && !stale) {
        const text = await cached.text();
        // 从改写文本还原上游分片地址，重建预取索引（进程重启后索引为空）
        rememberPlaylistSegments(epHash, decodeRewrittenRefs(text));
        runInBackground(
          bucket.put(key, text, {
            customMetadata: {
              src: meta.src ?? '',
              title: meta.title ?? '',
              count: String(Number(meta.count ?? '0') + 1),
              lastAccess: String(Date.now()),
              bytes: meta.bytes ?? '0',
              ver: meta.ver,
            },
          })
        );
        return new Response(text, {
          status: 200,
          headers: corsHeaders('application/vnd.apple.mpegurl'),
        });
      }
    }

    // 子播放列表（多码率 master 的媒体列表）：按地址独立缓存，起播少一次上游往返。
    // 键含过滤算法版本（升级自动失效）；6 小时后过期，避免上游分片列表变更后被钉住。
    if (bucket && !isTopLevel) {
      const subKey = await subPlaylistKey(targetUrl);
      try {
        const sub = await bucket.get(subKey);
        const subMeta = sub?.customMetadata ?? {};
        const fresh =
          subMeta.ver === String(FILTER_ALGO_VERSION) &&
          Date.now() - Number(subMeta.ts ?? 0) < 6 * 3600 * 1000;
        if (sub && fresh) {
          const text = await sub.text();
          rememberPlaylistSegments(epHash, decodeRewrittenRefs(text));
          return new Response(text, {
            status: 200,
            headers: corsHeaders('application/vnd.apple.mpegurl'),
          });
        }
      } catch {
        // 读取失败则正常回源
      }
    }

    try {
      const res = await fetchUpstream(target);
      if (!res.ok) {
        return NextResponse.json({ error: res.statusText }, { status: res.status });
      }
      const cleaned = await purgeDeadSegments(await res.text(), targetUrl);
      const { text, refs } = rewritePlaylist(cleaned, targetUrl, epHash);
      // 记录分片顺序索引，供该集播放时的并行预取
      if (epParam) {
        rememberPlaylistSegments(epHash, refs);
        // 起播预热：立即并行预取开头几个分片，消除首个冷分片的 5-8 秒等待
        if (bucket) {
          const anchor = refs.find((r) => !isPlaylistUrl(r));
          if (anchor) scheduleSegmentPrefetch(bucket, epHash, anchor);
        }
      }
      if (bucket && isTopLevel) {
        await bucket.put(playlistKey(epHash), text, {
          customMetadata: {
            src: targetUrl.slice(0, 512),
            title: '',
            count: '0',
            lastAccess: String(Date.now()),
            bytes: '0',
            ver: String(FILTER_ALGO_VERSION),
          },
        });
      }
      // 子播放列表改写结果落盘（小文件，命中后跳过上游往返）
      if (bucket && !isTopLevel && epParam) {
        const subKey = await subPlaylistKey(targetUrl);
        runInBackground(
          bucket
            .put(subKey, text, {
              customMetadata: {
                ver: String(FILTER_ALGO_VERSION),
                ts: String(Date.now()),
                src: targetUrl.slice(0, 512),
              },
            })
            .catch(() => undefined)
        );
      }
      const headers = corsHeaders('application/vnd.apple.mpegurl');
      // 带 ep 参数的请求承诺「每次实时回源过滤」，必须禁止 HTTP 缓存：否则播放器
      // 会把旧算法改写的列表按 max-age=31536000 钉在本地，过滤算法升级后永远
      // 不再更新（实测导致部署新算法后广告仍出现）。顶级列表内容随缓存桶更新，
      // 可长期缓存；分片内容不可变，也可长期缓存。
      if (!isTopLevel) {
        headers.set('Cache-Control', 'no-store');
      }
      return new Response(text, {
        status: 200,
        headers,
      });
    } catch {
      return NextResponse.json({ error: 'Error fetching playlist' }, { status: 500 });
    }
  }

  /* ---------- 分片 ---------- */
  if (bucket && epParam) {
    try {
      const obj = await bucket.get(await segmentKey(epParam, targetUrl));
      if (obj) {
        // 命中缓存：计数/活跃标记，并继续预取后续分片（预热相邻分片）
        noteSegmentHit(epParam);
        scheduleSegmentPrefetch(bucket, epParam, targetUrl);
        const bytes = await obj.arrayBuffer();
        const ct = obj.customMetadata?.ct || 'video/mp2t';
        return new Response(bytes, { status: 200, headers: corsHeaders(ct) });
      }
    } catch {
      // 读取失败则回源
    }
  }

  try {
    if (epParam) {
      noteSegmentMiss(epParam);
    }

    // 与当前分片下载并行：预取后续分片（各自独立连接，绕开上游单连接限速）
    if (bucket && epParam) {
      scheduleSegmentPrefetch(bucket, epParam, targetUrl);
    }

    const fallbackStream = async (): Promise<Response> => {
      const res = await fetchUpstream(target);
      if (!res.ok) {
        return NextResponse.json({ error: res.statusText }, { status: res.status });
      }
      const ct = res.headers.get('content-type') || 'video/mp2t';

      // 超大对象直接拒绝：Worker 内存/单次请求能力有限，强行转发会失败且拖慢实例
      // （真实 HLS 的 EXT-X-MAP 初始化段通常只有几 KB，不会命中该分支）
      const declared = Number(res.headers.get('content-length') || 0);
      if (declared > MAX_STREAM_BYTES) {
        return NextResponse.json(
          { error: `对象过大(${Math.round(declared / 1048576)}MB)，超过转发上限` },
          { status: 413 }
        );
      }

      // 常规分片：整块缓冲后落盘，之后播放/seek 直接命中磁盘，不再回源慢 CDN
      if (bucket && epParam && declared > 0 && declared <= MAX_SEGMENT_BYTES) {
        const buf = await res.arrayBuffer();
        if (buf.byteLength > 0) {
          noteSegmentCached(epParam, buf.byteLength);
          runInBackground(
            bucket
              .put(await segmentKey(epParam, targetUrl), buf, {
                customMetadata: { src: targetUrl.slice(0, 512), ct },
              })
              .catch(() => undefined)
          );
        }
        return new Response(buf, { status: 200, headers: corsHeaders(ct) });
      }

      // 流式转发：视频体量可能远大于 Worker 内存，整块 arrayBuffer 缓冲会 OOM，故逐块读取转发。
      if (res.body) {
        const reader = res.body.getReader();
        const stream = new ReadableStream<Uint8Array>({
          async pull(controller) {
            try {
              const { done, value } = await reader.read();
              if (done) {
                controller.close();
                return;
              }
              controller.enqueue(value);
            } catch (err) {
              controller.error(err);
            }
          },
          cancel(reason) {
            return reader.cancel(reason);
          },
        });
        return new Response(stream, { status: 200, headers: corsHeaders(ct) });
      }

      const buf = await res.arrayBuffer();
      return new Response(buf, { status: 200, headers: corsHeaders(ct) });
    };

    // 优先并行分段下载（多 Range 连接叠加吞吐，绕开上游单连接限速）；
    // 不支持 Range / 未知大小 / 超大对象时回退单连接路径
    if (bucket && epParam) {
      const fetched = await fetchSegmentBuffer(target);
      if (fetched && fetched.buf.byteLength > 0) {
        const key = await segmentKey(epParam, targetUrl);
        noteSegmentCached(epParam, fetched.buf.byteLength);
        runInBackground(
          bucket
            .put(key, fetched.buf, {
              customMetadata: { src: targetUrl.slice(0, 512), ct: fetched.contentType },
            })
            .catch(() => undefined)
        );
        return new Response(fetched.buf, {
          status: 200,
          headers: corsHeaders(fetched.contentType),
        });
      }
    }

    return await fallbackStream();
  } catch (err) {
    console.error('[video-cache] 分片回源失败:', err);
    return NextResponse.json({ error: 'Error fetching segment' }, { status: 500 });
  }
}
