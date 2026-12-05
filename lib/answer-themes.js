'use strict';

const commute = [
  ['过关排队', /排队|排隊|轮候|輪候/],
  ['高峰时段', /早高峰|晚高峰|繁忙时段|繁忙時段|上下班高峰/],
  ['口岸选择', /福田口岸|罗湖口岸|羅湖口岸|深圳湾口岸|深圳灣口岸|莲塘口岸|蓮塘口岸|皇岗口岸|皇崗口岸|落马洲|落馬洲/],
  ['换乘接驳', /换乘|轉乘|转乘|接驳|接駁|换线|轉線/],
  ['末班车', /末班车|末班車|尾班車|尾班车|收班/],
  ['到岗频率', /到岗|到崗|远程办公|遠程辦公|居家办公|居家辦公|WFH/i],
  ['通勤花费', /车费|車費|交通费|交通費|月票|票价|票價/],
  ['通勤耗时', /小时|小時|分钟|分鐘/],
  ['通勤疲劳', /疲惫|疲憊|太累|很累|吃不消|睡眠/]
];

const identity = [
  ['毕业与申请时点', /应届|應屆|非应届|非應屆|毕业日期|畢業日期|毕业后|畢業後/],
  ['聘用与工作证明', /offer|聘用|雇主|僱主|雇佣合同|僱傭合約|工作证明|工作證明/i],
  ['申请材料', /申请材料|申請材料|毕业证|畢業證|成绩单|成績單|证明文件|證明文件/],
  ['续签与延期', /续签|續簽|续期|續期|延期|延长逗留|延長逗留/],
  ['通常居住与永居', /通常居住|永久居留|永久居民|永居/]
];
const tax = [
  ['税收居民身份', /税收居民|稅收居民|税务居民|稅務居民|居民个人|居民個人/],
  ['居住与工作天数', /居住天[数數]|工作天[数數]|183\s*天|一百八十三天/],
  ['薪俸与工资所得', /薪俸[税稅]|工资薪金|工資薪金|薪金所得|工资所得/],
  ['两地申报', /报税|報稅|纳税申报|納稅申報|个税申报|個稅申報|汇算清缴|匯算清繳/],
  ['税款抵免', /税收抵免|稅收抵免|税额抵免|稅額抵免|抵免|避免双重征税|避免雙重徵稅/]
];

function answerThemes(topic, items) {
  const themes = {identity, tax, commute}[topic] || [];
  const groups = themes.map(([label, pattern]) => ({ label, pattern, matches: new Map() }));
  items.forEach((item, index) => {
    let url;
    try { url = new URL(item.Url); } catch { return; }
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password ||
        !/(^|\.)zhihu\.com$/i.test(url.hostname)) return;
    const id = url.pathname.match(/\/answer\/(\d+)(?:\/|$)/)?.[1];
    if (!id || (item.ContentType && !/^answer$/i.test(item.ContentType))) return;
    const text = typeof item.ContentText === 'string' ? item.ContentText : '';
    for (const { pattern, matches } of groups) {
      if (matches.has(id)) continue;
      const hit = pattern.exec(text);
      if (!hit) continue;
      const start = Math.max(0, hit.index - 75);
      const end = Math.min(text.length, hit.index + hit[0].length + 110);
      matches.set(id, { index, quote: text.slice(start, end).trim(), before: start > 0, after: end < text.length });
    }
  });
  return groups.filter(group => group.matches.size)
    .sort((a, b) => b.matches.size - a.matches.size)
    .map(group => ({ label: group.label, answers: [...group.matches.values()] }));
}

module.exports = { answerThemes };
