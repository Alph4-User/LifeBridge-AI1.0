// "What a real year looks like": a seeded Monte Carlo of one year of savings for one path.
// The monthly budget is the backbone. On top of it come only the things we can tie to a source:
// the Hong Kong tax calendar, published pay-rise and bonus surveys, published unemployment rates and
// tenancy custom. Every number lives in sim-params.mjs together with who published it and when.
// Personal spending (travel, family, gifts) is NOT guessed here; the user's own ledger carries it.
// It is an illustration, not a forecast for any individual.

import {itemsInMonth} from './ledger.mjs';
import {nextSimulationStart, simulationMonth} from './sim-calendar.mjs';
import {SIM_PARAMS, assumptionLines} from './sim-params.mjs';

export const ASSUMPTIONS = assumptionLines(SIM_PARAMS);
export {assumptionLines};

/** China's separate year-end-bonus tax: tax the bonus / 12 on the monthly table, then multiply back. */
export function szBonusTax(bonus) {
  if (!(bonus > 0)) return 0;
  const m = bonus / 12;
  const [rate, quick] = m <= 3000 ? [.03, 0] : m <= 12000 ? [.1, 210] : m <= 25000 ? [.2, 1410] : m <= 35000 ? [.25, 2660] : m <= 55000 ? [.3, 4410] : m <= 80000 ? [.35, 7160] : [.45, 15160];
  return Math.max(0, bonus * rate - quick);
}

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const between = (r, lo, hi) => lo + (hi - lo) * r();

function percentile(sorted, p) {
  const i = (sorted.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

/**
 * ctx: { path:'hk'|'sz'|'cross', monthly, baseline, salary, rent, living, hkTax, moving, items }
 *   monthly – budgeted net saving per month (RMB) WITHOUT the ledger items
 *   baseline – the monthly balance shown in the UI (budget + recurring ledger), for the dashed line
 *   items   – the user's ledger ("我的账本"), applied in the months they happen
 *   salary  – monthly take-home pay (RMB), used for bonus, raise and unemployment sizes
 *   rent    – monthly rent (RMB), used for the moving cost
 *   hkTax   – salaries tax already spread into `monthly` (RMB per month); re-timed to Jan/Apr
 *   moving  – true if the user would have to move to live on this path
 * options: runs, seed, start and startYear (first calendar month and its year), params (defaults to SIM_PARAMS)
 * Returns the raw per-run cumulative and monthly numbers; simulateYear summarises them.
 */
export function simulateRuns(ctx, { runs = 400, seed = 7, start = 1, startYear = nextSimulationStart().startYear, params = SIM_PARAMS, years = 1 } = {}) {
  if (!ctx || !Number.isFinite(ctx.monthly)) throw new TypeError('Invalid monthly balance');
  const path = ['hk', 'sz', 'cross'].includes(ctx.path) ? ctx.path : 'sz';
  const num = v => Number.isFinite(v) && v > 0 ? v : 0;
  const salary = num(ctx.salary), rent = num(ctx.rent), hkTax = path === 'sz' ? 0 : num(ctx.hkTax);
  const hkWork = path !== 'sz', szRent = path !== 'hk';
  const w = hkWork ? params.work.hk : params.work.sz;
  const [spLo, spHi] = params.assumed.spread;
  const spell = Math.max(1, Math.round(params.assumed.spellMonths));
  const Y = Math.min(3, Math.max(1, Math.trunc(Number(years)) || 1)), N = 12 * Y;
  const dates = Array.from({ length: N }, (_, i) => simulationMonth({start, startYear}, i));
  const months = dates.map(date => date.month);
  const bonusAmount = months => {
    const gross = salary * months;
    if (!hkWork) return gross - szBonusTax(gross);
    const avgRate = hkTax && salary ? hkTax / (salary + hkTax) : 0;
    return gross * (1 - avgRate);
  };
  const raiseMonth = hkWork ? 4 : 3;

  // What happens in each month of a typical year, for the chart markers and the month panel.
  const typical = dates.map(({month:cal, yearMonth}, n) => {
    const ev = [];
    if (ctx.moving && n === 0) ev.push(szRent ? { kind: 'move', name: '搬家：押一付三 + 中介费', amount: -rent * (params.moving.sz + 2) } : { kind: 'move', name: '搬家：押金两个月 + 中介费', amount: -(rent * params.moving.hk) });
    if (ctx.moving && szRent && (n === 1 || n === 2)) ev.push({ name: '已预付，不用交租', amount: rent });
    if (hkTax && cal === 1) ev.push({ kind: 'tax', name: '香港税单', amount: -hkTax * 12 * params.tax.hkFirstInstalment });
    if (hkTax && cal === 4) ev.push({ kind: 'tax', name: '香港税单（第二期）', amount: -hkTax * 12 * (1 - params.tax.hkFirstInstalment) });
    if (salary && cal === 1) ev.push({ kind: 'bonus', name: hkWork ? '年终花红 / 双粮' : '年终奖', amount: bonusAmount(w.bonusMonths), chance: w.bonusShare, bonus: true });
    if (salary && cal === raiseMonth) ev.push({ kind: 'raise', name: '年度调薪', amount: salary * w.raiseMean, chance: w.raiseShare, raise: true });
    if (Array.isArray(ctx.items)) ev.push(...itemsInMonth(ctx.items, path, cal, yearMonth));
    return ev;
  });

  const r = rng(seed);
  const totals = Array.from({ length: N }, () => []);
  const nets = Array.from({ length: N }, () => []);
  // What actually happened in each simulated month (jobless, bonus received, raise received), for the picture view.
  const marks = Array.from({ length: N }, () => []);
  // P(a spell starts this year) × spell length = 12 × unemployment rate, so the expected number of
  // jobless months over a year equals what the published rate implies.
  const spellChance = Math.min(1, 12 * w.unemployment / spell);
  for (let run = 0; run < runs; run++) {
    let cum = 0, raise = 0;
    const jobless = new Set();
    for (let i = 0; i < N; i++) {
      if (i % 12 === 0 && r() < spellChance) { const s0 = Math.floor(r() * 12); for (let k = 0; k < spell; k++) jobless.add(i + (s0 + k) % 12); }
      const seen = [];
      let net = ctx.monthly + hkTax + raise;     // tax is paid as lump sums below, not monthly
      if (jobless.has(i)) { net -= salary + raise; seen.push('jobless'); } // no pay this month
      for (const ev of typical[i]) {
        if (ev.chance !== undefined && r() >= ev.chance) continue;
        if (ev.raise) { const inc = salary * w.raiseMean * between(r, spLo, spHi); raise += inc; net += inc; seen.push('raise'); continue; }
        if (ev.bonus) seen.push('bonus');
        net += ev.bonus ? bonusAmount(w.bonusMonths * between(r, spLo, spHi)) : ev.amount;
      }
      cum += net;
      totals[i].push(cum); nets[i].push(net); marks[i].push(seen);
    }
  }
  return { months, typical, totals, nets, marks };
}

export function simulateYear(ctx, options = {}) {
  const { months, typical, totals, nets } = simulateRuns(ctx, options);
  return months.map((cal, i) => {
    const t = totals[i].sort((a, b) => a - b), n = nets[i].sort((a, b) => a - b);
    return {
      month: i + 1, cal,
      low: percentile(t, .1), mid: percentile(t, .5), high: percentile(t, .9),
      net: percentile(n, .5), baseline: (Number.isFinite(ctx.baseline) ? ctx.baseline : ctx.monthly) * (i + 1),
      events: typical[i].filter(e => !(e.own && (e.steady || Math.abs(e.amount) < 300))).map(e => ({ kind: e.kind || (e.own ? 'own' : ''), name: e.name, amount: e.amount, chance: e.chance, own: !!e.own }))
    };
  });
}
