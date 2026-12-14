import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { cleanSearchTitle, PosterLibrary } from '../src/posters.js';

test('封面搜索会从发布名中提取干净的中文片名', () => {
  const cases = [
    ['测量世界（HEYUFEI）Measuring the World 2012 BluRay 1080pAAC x264-中文字幕', '测量世界', '2012'],
    ['【www btmyth com】[电锯惊魂 Ⅰ 2004 中英字幕]', '电锯惊魂', '2004'],
    ['[www NowYS org]堕落天使 Fallen Angels 1995 BDRip x264 2Audio AAC INT-NowYS', '堕落天使', '1995'],
    ['千年女优 Millennium actress 2001 JP BluRay 1916x1036p x264 FLAC-KOOK [中英字幕]', '千年女优', '2001'],
    ['[电影天堂www dytt89 com]情书BD中字', '情书', null],
    ['花样年华', '花样年华', null],
  ];
  for (const [raw, query, year] of cases) {
    const result = cleanSearchTitle(raw);
    assert.equal(result.query, query, raw);
    assert.equal(result.year, year, raw);
  }
});


test('本地 folder/poster 图片优先作为封面，不需要访问豆瓣', async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cinesync-poster-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const mediaDir = path.join(tmp, 'media');
  const dataDir = path.join(tmp, 'data');
  const movieDir = path.join(mediaDir, 'movies');
  fs.mkdirSync(movieDir, { recursive: true });
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(path.join(movieDir, 'demo.mp4'), Buffer.alloc(16));
  // 最小 JPEG 头 + 结束标记，足够用于本地封面复制。
  fs.writeFileSync(path.join(movieDir, 'folder.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));

  const posters = new PosterLibrary({ dataDir, mediaDir });
  const result = await posters.refresh([{
    id: 'demo-poster',
    relPath: 'movies/demo.mp4',
    title: 'Demo',
    filename: 'demo.mp4',
  }], { limit: 1, deadlineMs: 5000 });
  assert.equal(result.updated, 1);
  assert.equal(posters.has('demo-poster'), true);
  assert.deepEqual([...fs.readFileSync(posters.fileFor('demo-poster')).subarray(0, 3)], [0xff, 0xd8, 0xff]);
});
