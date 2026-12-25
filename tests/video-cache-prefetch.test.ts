import { describe, expect, it } from 'vitest';

import {
  buildProxyUrl,
  decodeRewrittenRefs,
  getNextSegmentUrls,
  rememberPlaylistSegments,
} from '@/lib/video-cache';

describe('分片并行预取索引', () => {
  it('getNextSegmentUrls 返回当前分片之后的预取窗口', () => {
    rememberPlaylistSegments('epA', ['u1', 'u2', 'u3', 'u4', 'u5', 'u6']);
    expect(getNextSegmentUrls('epA', 'u2')).toEqual(['u3', 'u4', 'u5', 'u6']);
    expect(getNextSegmentUrls('epA', 'u5')).toEqual(['u6']);
    expect(getNextSegmentUrls('epA', 'u6')).toEqual([]);
    expect(getNextSegmentUrls('epA', '不存在')).toEqual([]);
    expect(getNextSegmentUrls('epB', 'u1')).toEqual([]);
  });

  it('rememberPlaylistSegments 过滤子播放列表引用', () => {
    rememberPlaylistSegments('epC', ['https://c/1.ts', 'https://c/sub.m3u8', 'https://c/2.ts']);
    expect(getNextSegmentUrls('epC', 'https://c/1.ts')).toEqual(['https://c/2.ts']);
  });

  it('rememberPlaylistSegments 忽略空输入与空 epHash', () => {
    rememberPlaylistSegments('', ['u1']);
    rememberPlaylistSegments('epD', []);
    rememberPlaylistSegments('epD', ['https://c/sub.m3u8']);
    expect(getNextSegmentUrls('epD', 'u1')).toEqual([]);
  });

  it('索引容量淘汰最旧条目', () => {
    for (let i = 0; i < 70; i++) {
      rememberPlaylistSegments(`cap${i}`, ['s0', 's1']);
    }
    // PLAYLIST_INDEX_MAX=64，最旧的被淘汰
    expect(getNextSegmentUrls('cap0', 's0')).toEqual([]);
    expect(getNextSegmentUrls('cap69', 's0')).toEqual(['s1']);
  });

  it('decodeRewrittenRefs 还原改写后的上游地址', () => {
    const u1 = 'https://cdn.example.com/a/1.ts';
    const u2 = 'https://cdn.example.com/a/2.ts?sign=abc';
    const text = ['#EXTM3U', buildProxyUrl(u1, 'e1'), buildProxyUrl(u2, 'e1')].join('\n');
    expect(decodeRewrittenRefs(text)).toEqual([u1, u2]);
  });
});
