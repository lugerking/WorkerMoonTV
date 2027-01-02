/* eslint-disable @typescript-eslint/no-explicit-any, no-console */

import { NextRequest, NextResponse } from 'next/server';

import { getAuthInfoFromCookie } from '@/lib/auth';
import { handleAutoCacheReport, isAutoCacheEnabled } from '@/lib/video-cache-auto';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function requireUser(request: NextRequest): { ok: boolean } {
  const authInfo = getAuthInfoFromCookie(request);
  return { ok: !!(authInfo && authInfo.username) };
}

/** 查询自动缓存开关（供播放页决定是否上报） */
export async function GET(request: NextRequest) {
  if (!requireUser(request).ok) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const enabled = await isAutoCacheEnabled();
  return NextResponse.json(
    { enabled },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

/**
 * 播放页上报（每次切集/首播触发）：
 * - currentUrl / nextUrl → 排队整集缓存（当前集优先）
 * - finishedUrl + finishedRatio → 看完（≥90%）的集自动清理缓存
 */
export async function POST(request: NextRequest) {
  if (!requireUser(request).ok) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    let body: any = {};
    try {
      body = await request.json();
    } catch {
      // 允许空 body
    }
    const result = await handleAutoCacheReport(body);
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('[video-cache-auto] 上报处理失败:', err);
    return NextResponse.json(
      { error: '处理失败', details: (err as Error).message },
      { status: 500 }
    );
  }
}
