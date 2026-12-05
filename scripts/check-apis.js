'use strict';
// 一键自检：读取 .env 里的 ZHIHU_API_KEY，逐个调用知乎开放平台接口，打印通过或失败。
// 用法： npm run check:api   （不会打印密钥）
if (typeof process.loadEnvFile === 'function') { try { process.loadEnvFile() } catch (e) { if (e.code !== 'ENOENT') throw e } }
const key = process.env.ZHIHU_API_KEY?.trim();
if (!key) { console.log('✗ 没找到 ZHIHU_API_KEY。请先在项目文件夹的 .env 里填好它，再运行这个命令。'); process.exit(1) }
const base = 'https://developer.zhihu.com';
const headers = () => ({ Authorization: 'Bearer ' + key, 'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)) });
const reasons = { 401: '密钥不对或已失效', 403: '这个密钥没有该接口的权限', 429: '额度或频率受限，稍后再试' };
async function check(name, fn) {
  try {
    const note = await fn();
    console.log('✓ ' + name + (note ? '  ' + note : ''));
    return true;
  } catch (e) {
    console.log('✗ ' + name + '  ' + (e.message || e));
    return false;
  }
}
async function getJson(path) {
  const res = await fetch(base + path, { headers: headers(), redirect: 'error', signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error('HTTP ' + res.status + '（' + (reasons[res.status] || '服务异常') + '）');
  const body = await res.json().catch(() => { throw new Error('返回内容不是 JSON') });
  if (body.Code !== 0) throw new Error('接口返回 Code=' + body.Code + (body.Message ? ' ' + body.Message : ''));
  return body.Data;
}
(async () => {
  const results = [];
  results.push(await check('知乎搜索 zhihu_search', async () => { const d = await getJson('/api/v1/content/zhihu_search?Query=' + encodeURIComponent('香港 求职') + '&Count=3'); return '返回 ' + (d.Items?.length ?? 0) + ' 条' }));
  results.push(await check('全网搜索 global_search', async () => { const d = await getJson('/api/v1/content/global_search?Query=' + encodeURIComponent('香港 薪俸税') + '&Count=3'); return '返回 ' + (d.Items?.length ?? 0) + ' 条' }));
  results.push(await check('知乎热榜 hot_list', async () => { const d = await getJson('/api/v1/content/hot_list?Limit=5'); return '返回 ' + (d.Items?.length ?? 0) + ' 条' }));
  results.push(await check('知乎直答 chat/completions', async () => {
    const res = await fetch(base + '/v1/chat/completions', { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(60000), headers: { ...headers(), 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'zhida-fast-1p5', messages: [{ role: 'user', content: '用一句话说你好' }], stream: false }) });
    if (!res.ok) throw new Error('HTTP ' + res.status + '（' + (reasons[res.status] || '服务异常') + '）');
    const body = await res.json().catch(() => ({}));
    if (!body?.choices?.[0]?.message?.content) throw new Error('返回里没有回答内容');
  }));
  const ok = results.filter(Boolean).length;
  console.log('\n' + ok + ' / ' + results.length + ' 个接口通过' + (ok === results.length ? '，全部正常。' : '。失败的那几个，把上面那几行复制给我。'));
  process.exit(ok === results.length ? 0 : 1);
})();
