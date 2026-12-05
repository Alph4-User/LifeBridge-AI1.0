// Rough monthly tax and mandatory-deduction estimates for the three paths.
// These are planning estimates for a single person with no other allowances, not tax advice.
// Figures checked 2026-12-05 against the sources listed in TAX_SOURCES; review them each year.

// Hong Kong salaries tax, year of assessment 2026/27.
const HK_BASIC_ALLOWANCE = 145000;          // IRD: basic allowance from 2026/27
const HK_BANDS = [[50000, .02], [50000, .06], [50000, .10], [50000, .14], [Infinity, .17]];
const HK_STANDARD_RATE = [[5000000, .15], [Infinity, .16]]; // standard rate on net income
// MPF employee mandatory contribution (MPFA): 5% of relevant income,
// none below HK$7,100/month, capped at HK$30,000/month; deductible up to HK$18,000/year.
const MPF = { rate: .05, min: 7100, max: 30000, deductibleCap: 18000 };

// Shenzhen employee social insurance and housing fund (personal share only).
// Pension base 4,775–27,549 (2025-07 to 2026-06); medical base 6,727–33,633 (2026);
// unemployment base floor is the city minimum wage 2,520.
const SZ_CONTRIBUTIONS = [
  { label: '养老保险 8%', rate: .08, min: 4775, max: 27549 },
  { label: '医疗保险 2%', rate: .02, min: 6727, max: 33633 },
  { label: '失业保险 0.2%', rate: .002, min: 2520, max: 43659 },
  // Housing fund: 5% is the legal minimum employee rate in Shenzhen; many employers use more.
  // Base cap approximated with the medical cap; it only binds at high salaries.
  { label: '住房公积金 5%（按最低比例）', rate: .05, min: 2520, max: 33633 }
];
// Mainland comprehensive income tax: 60,000/year basic deduction, annual progressive brackets.
const CN_BASIC_DEDUCTION = 60000;
const CN_BRACKETS = [[36000, .03], [144000, .10], [300000, .20], [420000, .25], [660000, .30], [960000, .35], [Infinity, .45]];

export const TAX_SOURCES = [
  { label: '香港税务局：2026/27 基本免税额', url: 'https://www.ird.gov.hk/chs/tax/budget.htm' },
  { label: '积金局：强积金强制性供款', url: 'https://www.mpfa.org.hk/en/mpf-system/mandatory-contributions' },
  { label: '深圳社保缴费基数与比例（汇总）', url: 'https://m.bendibao.com/bsy3352.html' }
];

const round = value => Math.round(value * 100) / 100;

function progressive(amount, bands) {
  let left = Math.max(0, amount), tax = 0;
  for (const [width, rate] of bands) {
    const slice = Math.min(left, width);
    tax += slice * rate;
    left -= slice;
    if (left <= 0) break;
  }
  return tax;
}

function cnTax(annualTaxable) {
  let tax = 0, lower = 0;
  for (const [upper, rate] of CN_BRACKETS) {
    if (annualTaxable <= lower) break;
    tax += (Math.min(annualTaxable, upper) - lower) * rate;
    lower = upper;
  }
  return tax;
}

// Hong Kong: monthly salary in HKD -> monthly MPF + salaries tax (HKD).
export function hongKongDeductions(monthlySalary) {
  const salary = Math.max(0, Number(monthlySalary) || 0);
  const mpf = salary < MPF.min ? 0 : Math.min(salary, MPF.max) * MPF.rate;
  const annual = salary * 12;
  const net = Math.max(0, annual - Math.min(mpf * 12, MPF.deductibleCap));
  const progressiveTax = progressive(net - HK_BASIC_ALLOWANCE, HK_BANDS);
  const standardTax = progressive(net, HK_STANDARD_RATE);
  const tax = Math.min(progressiveTax, standardTax) / 12;
  return {
    monthly: round(mpf + tax),
    parts: [{ label: '强积金 5%', amount: round(mpf) }, { label: '薪俸税（按月平摊）', amount: round(tax) }]
  };
}

// Shenzhen: monthly salary in RMB -> monthly social insurance + housing fund + IIT (RMB).
export function shenzhenDeductions(monthlySalary) {
  const salary = Math.max(0, Number(monthlySalary) || 0);
  const parts = salary ? SZ_CONTRIBUTIONS.map(c => ({
    label: c.label, amount: round(Math.min(Math.max(salary, c.min), c.max) * c.rate)
  })) : [];
  const social = parts.reduce((sum, p) => sum + p.amount, 0);
  const tax = cnTax(salary * 12 - CN_BASIC_DEDUCTION - social * 12) / 12;
  parts.push({ label: '个人所得税（按月平摊）', amount: round(tax) });
  return { monthly: round(social + tax), parts };
}

// Path-level estimate in the path's own salary currency.
export function estimateDeductions(pathId, monthlySalary) {
  if (pathId === 'sz') return { ...shenzhenDeductions(monthlySalary), currency: 'RMB', note: '按非深户、无专项附加扣除估算；公积金按最低 5%，实际以雇主为准。公积金和养老个人账户日后可以取回或领取。' };
  const hk = hongKongDeductions(monthlySalary);
  return {
    ...hk, currency: 'HKD',
    note: pathId === 'cross'
      ? '按香港薪俸税和强积金估算。若你被认定为内地税收居民，可能还需在内地就境外所得申报并补足差额，须向税务机关核实。'
      : '按单身、仅基本免税额估算；不含花红及其他免税额。'
  };
}
