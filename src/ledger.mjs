// One-year budget with the user's own extra items ("记一笔") on top of the regular monthly budget.
// Amounts are RMB. Nothing here is a forecast: it is plain arithmetic on what the user typed.

export const FREQUENCIES = { monthly: { label: '每月', times: 12 }, quarterly: { label: '每季度', times: 4 }, yearly: { label: '每年一次', times: 1 }, once: { label: '只有一次', times: 1 } };
export const PATH_IDS = ['hk', 'sz', 'cross'];
// Things the "real year" simulation does not already model (bonus, CNY, holidays, moving are built in).
export const PRESETS = [
  { name: '回家探亲', kind: 'expense', amount: 1500, freq: 'quarterly' },
  { name: '聚餐娱乐', kind: 'expense', amount: 800, freq: 'monthly' },
  { name: '健身', kind: 'expense', amount: 400, freq: 'monthly' },
  { name: '给家里钱', kind: 'expense', amount: 1000, freq: 'monthly' },
  { name: '换手机电脑', kind: 'expense', amount: 6000, freq: 'once', month: 9 },
  { name: '考证报班', kind: 'expense', amount: 5000, freq: 'once', month: 3 },
  { name: '兼职收入', kind: 'income', amount: 1000, freq: 'monthly' },
  { name: '购物', kind: 'expense', amount: 1000, freq: 'monthly' },
  { name: '游戏充值', kind: 'expense', amount: 300, freq: 'monthly' },
  { name: '会员订阅', kind: 'expense', amount: 150, freq: 'monthly' },
  { name: '定投理财', kind: 'expense', amount: 1000, freq: 'monthly' },
  { name: '写作稿费', kind: 'income', amount: 800, freq: 'monthly' },
  { name: '创作收入', kind: 'income', amount: 500, freq: 'monthly' }
];

export function habitPresetIndex(items, preset) {
  return items.findIndex(item => item.source === 'theatre-preset' && item.name === preset.name && item.kind === preset.kind);
}

export function theatrePresetItem(preset, { path, yearMonth } = {}) {
  const {month, ...item} = preset;
  if (path) return {...item, freq:'once', paths:[path], yearMonth, source:'theatre-month'};
  const habit = {...item, paths:[...PATH_IDS], source:'theatre-preset'};
  if (preset.freq === 'once') return {...habit, yearMonth};
  return preset.freq === 'monthly' ? habit : {...habit, month:month || new Date().getMonth()+1};
}

export function moveLedgerEntry(item, yearMonth) {
  if (!item || item.freq === 'monthly' || !validYearMonth(yearMonth)) return null;
  const {month, year, ...entry} = item;
  return item.freq === 'once' ? {...entry, yearMonth} : {...entry, month:Number(yearMonth.slice(5))};
}

function validYearMonth(value) {
  return typeof value === 'string' && /^(?!0000)[0-9]{4}-(0[1-9]|1[0-2])$/.test(value) && value.length === 7;
}

export function habitPresetItem(items, preset, confirm, yearMonth) {
  const existing = items.filter(item => validItem(item) && item.source === undefined
    && item.name === preset.name && item.kind === preset.kind && item.freq === preset.freq
    && PATH_IDS.every(path => item.paths.includes(path)));
  const total = existing.reduce((sum, item) => sum + item.amount, 0);
  if (existing.length && !confirm(total, preset.amount)) return null;
  return theatrePresetItem(preset,{yearMonth});
}

export function monthPresetItem(items, preset, path, yearMonth, confirm) {
  const monthly = items.filter(item => item.name === preset.name && item.kind === preset.kind
    && item.freq === 'monthly' && item.paths.includes(path)).reduce((sum,item)=>sum+item.amount,0);
  if (monthly && !confirm(monthly, preset.amount)) return null;
  return theatrePresetItem(preset,{path,yearMonth});
}

export function validItem(item) {
  return !!item && typeof item.name === 'string' && item.name.trim().length > 0 && item.name.length <= 20
    && (item.kind === 'expense' || item.kind === 'income')
    && Object.hasOwn(FREQUENCIES, item.freq)
    && (item.month === undefined || (Number.isInteger(item.month) && item.month >= 1 && item.month <= 12))
    && (item.source === undefined || item.source === 'theatre-preset' || (item.source === 'theatre-month' && item.freq === 'once'))
    && (item.yearMonth === undefined || (item.freq === 'once' && validYearMonth(item.yearMonth)
      && item.month === undefined && item.year === undefined))
    && (item.year === undefined || (item.freq === 'once' && Number.isInteger(item.year) && item.year >= 0 && item.year <= 2))
    && Number.isFinite(item.amount) && item.amount > 0 && item.amount <= 1e8
    && Array.isArray(item.paths) && item.paths.length > 0 && item.paths.every(p => PATH_IDS.includes(p));
}

// Signed yearly effect of one item: negative for spending, positive for income.
export function yearlyEffect(item) {
  if (!validItem(item)) return 0;
  return (item.kind === 'expense' ? -1 : 1) * item.amount * FREQUENCIES[item.freq].times;
}

// Average monthly effect on one path, RMB. Only RECURRING items (monthly / quarterly /
// yearly) belong here: this number is the steady rate used by the three-path comparison and
// by anything that extrapolates past one year. A 'once' item is a single dated event and is
// applied by the one-year simulation at its own month instead, never as a permanent rate.
export function monthlyAverage(items, pathId) {
  const mine = items.filter(i => validItem(i) && i.paths.includes(pathId) && i.freq !== 'once');
  const sum = kind => mine.filter(i => i.kind === kind).reduce((s, i) => s + i.amount * FREQUENCIES[i.freq].times, 0) / 12;
  return { expense: sum('expense'), income: sum('income') };
}

// The items that land in a given calendar month (1–12) for one path, signed RMB.
export function itemsInMonth(items, pathId, cal, yearMonth) {
  return items.filter(i => validItem(i) && i.paths.includes(pathId)).filter(i => {
    // Legacy dates lack an anchor. Keep the record, but wait for an explicit date before charging it.
    if (i.freq === 'once') return i.yearMonth !== undefined && i.yearMonth === yearMonth;
    const start = i.month || 1;
    if (i.freq === 'monthly') return true;
    if (i.freq === 'quarterly') return (cal - start + 12) % 3 === 0;
    return cal === start;
  }).map(i => ({ name: i.name, amount: i.kind === 'expense' ? -i.amount : i.amount, own: true, steady: i.freq === 'monthly', freq: i.freq, source: i.source }));
}

// rows: [{id, yearly}] from the comparison. Returns one summary per path (first year, so a
// 'once' item counts exactly once).
export function applyLedger(rows, items = []) {
  const valid = items.filter(validItem);
  return rows.filter(r => Number.isFinite(r.yearly)).map(r => {
    const mine = valid.filter(i => i.paths.includes(r.id));
    const spend = mine.filter(i => i.kind === 'expense').reduce((s, i) => s - yearlyEffect(i), 0);
    const earn = mine.filter(i => i.kind === 'income').reduce((s, i) => s + yearlyEffect(i), 0);
    return { id: r.id, base: r.yearly, spend, earn, total: r.yearly - spend + earn, count: mine.length };
  });
}

// Saved in this browser only, per account when we know it.
const keyFor = owner => 'lb-ledger:' + (owner || 'guest');
export function loadLedger(owner, storage = globalThis.localStorage) {
  try { const list = JSON.parse(storage.getItem(keyFor(owner)) || '[]'); return Array.isArray(list) ? list.filter(validItem).slice(0, 50) : []; }
  catch { return []; }
}
export function saveLedger(owner, items, storage = globalThis.localStorage) {
  try { storage.setItem(keyFor(owner), JSON.stringify(items.filter(validItem).slice(0, 50))); } catch {}
}
