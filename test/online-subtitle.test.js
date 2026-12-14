import test from 'node:test';
import assert from 'node:assert/strict';

import { OnlineSubtitleProvider, onlineSubtitleFilename } from '../src/online-subtitles.js';

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const bundle = {
  match: { name: 'Dune: Part Two', imdb: 'tt15239678' },
  title: { name: 'Dune: Part Two', year: 2024, imdb: 'tt15239678' },
  subtitles: {
    total: 3,
    items: [
      { id: 11, language: 'zh', format: 'srt', release_name: 'Dune.Part.Two.2024.1080p.WEB-DL.H264.AAC-InMemoryOfEVO', cues: 100, bytes: 1000 },
      { id: 12, language: 'en', format: 'ass', release_name: 'Dune.Part.Two.2024.1080p.BluRay', cues: 90, bytes: 900 },
      { id: 13, language: 'zh', format: 'ass', release_name: 'Dune.Part.Two.2024.2160p.WEB-DL.H265', cues: 80, bytes: 800 },
    ],
  },
};

test('在线字幕：按发布名搜索、语言过滤与精确匹配排序', async () => {
  const calls = [];
  const provider = new OnlineSubtitleProvider({
    base: 'https://subtitle.test',
    fetchImpl: async (url) => {
      calls.push(String(url));
      return jsonResponse(bundle);
    },
  });
  const result = await provider.search({
    release: 'Dune.Part.Two.2024.1080p.WEB-DL.H264.AAC',
    language: 'zh',
    limit: 10,
  });
  assert.equal(result.title.name, 'Dune: Part Two');
  assert.equal(result.items.length, 2, '只保留中文');
  assert.equal(result.items[0].id, 11, '精确发布名应排到第一');
  assert.equal(result.items[0].format, 'srt');
  assert.match(calls[0], /\/v1\/by-releasename/);
  assert.match(calls[0], /lang=zh/);
});

test('在线字幕：发布名无结果时回退到片名搜索', async () => {
  const calls = [];
  const provider = new OnlineSubtitleProvider({
    base: 'https://subtitle.test',
    fetchImpl: async (url) => {
      calls.push(String(url));
      if (String(url).includes('/by-releasename')) {
        return jsonResponse({ title: { name: 'x' }, subtitles: { total: 0, items: [] } });
      }
      return jsonResponse(bundle);
    },
  });
  const result = await provider.search({
    release: '沙丘2.Dune.Part.Two.2024.1080p.WEB-DL.H264.AAC',
    language: 'zh',
  });
  assert.ok(result.items.length > 0);
  assert.ok(calls.some((url) => url.includes('/v1/by-title')));
});

test('在线字幕：下载内容识别格式并限制大小', async () => {
  const provider = new OnlineSubtitleProvider({
    base: 'https://subtitle.test',
    fetchImpl: async () => new Response('[Script Info]\n[Events]\nDialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,hi', {
      status: 200,
      headers: { 'content-type': 'text/x-ass' },
    }),
  });
  const file = await provider.download(123);
  assert.equal(file.format, 'ass');
  assert.match(file.buffer.toString(), /^\[Script Info\]/);

  const tooLarge = new OnlineSubtitleProvider({
    base: 'https://subtitle.test',
    fetchImpl: async () => new Response('x', {
      status: 200,
      headers: { 'content-type': 'text/plain', 'content-length': String(6 * 1024 * 1024) },
    }),
  });
  await assert.rejects(() => tooLarge.download(1), /超过 5 MB/);

  await assert.rejects(() => provider.download('../etc/passwd'), /ID 无效/);
  assert.equal(onlineSubtitleFilename({ title: '沙丘2', language: 'zh', format: 'srt' }), '沙丘2.zh.srt');
});
