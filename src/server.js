import { createApp } from './app.js';

const { server, cfg, close } = await createApp();

server.listen(cfg.port, cfg.host, () => {
  console.log('');
  console.log('  🎬  CineSync 同步影院已启动');
  console.log(`  ➜  本机访问   http://localhost:${cfg.port}`);
  console.log(`  ➜  影片目录   ${cfg.mediaDir}`);
  console.log(`  ➜  数据目录   ${cfg.dataDir}`);
  console.log(`  ➜  画质上限   ${cfg.hlsMaxHeight}p`);
  console.log('');
});

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n[server] 收到 ${signal}，正在退出…`);
  const timer = setTimeout(() => process.exit(1), 10_000);
  timer.unref();
  try {
    await close();
  } catch (err) {
    console.warn('[server] 关闭时出错', err);
  }
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (err) => {
  console.error('[server] 未处理的 Promise 拒绝', err);
});
