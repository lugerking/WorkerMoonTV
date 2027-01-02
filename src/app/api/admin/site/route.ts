/* eslint-disable @typescript-eslint/no-explicit-any,no-console */

import { NextRequest, NextResponse } from 'next/server';

import { getAuthInfoFromCookie } from '@/lib/auth';
import { getConfig } from '@/lib/config';
import { setSiteConfig } from '@/lib/kv.db';
import { isAdmin } from '@/lib/users';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const storageType = process.env.NEXT_PUBLIC_STORAGE_TYPE || 'localstorage';
  if (storageType === 'localstorage') {
    return NextResponse.json(
      {
        error: '不支持本地存储进行管理员配置',
      },
      { status: 400 }
    );
  }

  try {
    const body = await request.json();

    const authInfo = getAuthInfoFromCookie(request);
    if (!authInfo || !authInfo.username) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const username = authInfo.username;

    const {
      SiteName,
      Announcement,
      SearchDownstreamMaxPage,
      SiteInterfaceCacheTime,
      ImageProxy,
      DoubanProxy,
      DisableYellowFilter,
      ImageCacheLimit,
      VideoCacheLimitGB,
      AutoCacheEnabled,
    } = body as {
      SiteName: string;
      Announcement: string;
      SearchDownstreamMaxPage: number;
      SiteInterfaceCacheTime: number;
      ImageProxy: string;
      DoubanProxy: string;
      DisableYellowFilter: boolean;
      ImageCacheLimit: number;
      VideoCacheLimitGB: number;
      AutoCacheEnabled: boolean;
    };

    // 参数校验
    if (
      typeof SiteName !== 'string' ||
      typeof Announcement !== 'string' ||
      typeof SearchDownstreamMaxPage !== 'number' ||
      typeof SiteInterfaceCacheTime !== 'number' ||
      typeof ImageProxy !== 'string' ||
      typeof DoubanProxy !== 'string' ||
      typeof DisableYellowFilter !== 'boolean' ||
      typeof ImageCacheLimit !== 'number' ||
      typeof VideoCacheLimitGB !== 'number' ||
      typeof AutoCacheEnabled !== 'boolean'
    ) {
      return NextResponse.json({ error: '参数格式错误' }, { status: 400 });
    }

    const adminConfig = await getConfig();

    // 权限校验（用户角色存于用户数据存储）
    if (username !== process.env.USERNAME && !(await isAdmin(username))) {
      return NextResponse.json({ error: '权限不足' }, { status: 401 });
    }

    // 更新缓存中的站点设置（保留 AllowRegister 等未在表单中提交的字段）
    adminConfig.SiteConfig = {
      ...adminConfig.SiteConfig,
      SiteName,
      Announcement,
      SearchDownstreamMaxPage,
      SiteInterfaceCacheTime,
      ImageProxy,
      DoubanProxy,
      DisableYellowFilter,
      ImageCacheLimit: Math.max(0, Math.floor(ImageCacheLimit)),
      VideoCacheLimitGB: Math.max(0, Number(VideoCacheLimitGB) || 0),
      AutoCacheEnabled,
    };

    // 写入 KV（仅「站点设置」分片）
    await setSiteConfig(adminConfig.SiteConfig);

    return NextResponse.json(
      { ok: true },
      {
        headers: {
          'Cache-Control': 'no-store', // 不缓存结果
        },
      }
    );
  } catch (error) {
    console.error('更新站点配置失败:', error);
    return NextResponse.json(
      {
        error: '更新站点配置失败',
        details: (error as Error).message,
      },
      { status: 500 }
    );
  }
}
