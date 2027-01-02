/**
 * Next.js 启动钩子：恢复自动缓存的持久化队列。
 * 仅 Node.js 运行时执行（Edge/Workers 环境跳过，行为与旧版一致）。
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  try {
    const { ensureQueueRestored } = await import('./lib/video-cache-auto.js');
    ensureQueueRestored();
  } catch {
    // 恢复失败不影响服务启动
  }
}
