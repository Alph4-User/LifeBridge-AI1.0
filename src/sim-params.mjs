// Every number the one-year simulation depends on, with where it came from.
// status:
//   sourced – a published figure; `source` says who published it and when
//   rule    – a rule we apply (tax calendar, tenancy custom) rather than a statistic
//   assumed – our own modelling choice; there is no statistic behind it, and the UI says so
//   ref     – shown for cross-checking only; the simulation does not use it
// `verify` is what /api/sim-params/verify searches for to confirm the figure is still in the source.
// Changing a value here changes the simulation, the text shown to users and the verify list together.

export const SIM_ENTRIES = [
  {
    id: 'hk.raiseShare', path: ['work', 'hk', 'raiseShare'], value: 0.926, status: 'sourced',
    label: '香港：今年给员工加薪的公司比例',
    source: { publisher: '香港人力资源管理学会 HKIHRM（The Standard 报道）', title: '2026 年薪酬趋势调查：173 间公司、约 18 万名雇员', url: 'https://www.thestandard.com.hk/news/article/343751/', date: '2026-10-22', grade: 'B' },
    note: '6.7% 的公司冻薪。这是“公司比例”，不是“员工比例”。',
    verify: { query: '香港人力资源管理学会 2026 薪酬趋势调查 92.6% 公司加薪 平均加薪 2.8%', needles: ['92.6'] }
  },
  {
    id: 'hk.raiseMean', path: ['work', 'hk', 'raiseMean'], value: 0.028, status: 'sourced',
    label: '香港：平均加薪幅度',
    source: { publisher: '香港人力资源管理学会 HKIHRM（The Standard 报道）', title: '2026 年薪酬趋势调查', url: 'https://www.thestandard.com.hk/news/article/343751/', date: '2026-10-22', grade: 'B' },
    note: '扣除通胀后的实质加薪约 1.1%。官方工资指数（统计处）2026 年 3 月名义同比 +3.4%，见下方对照。',
    verify: { query: 'HKIHRM 2026 pay trend survey Hong Kong average pay rise 2.8 percent', needles: ['2.8'] }
  },
  {
    id: 'hk.bonusShare', path: ['work', 'hk', 'bonusShare'], value: 0.839, status: 'sourced',
    label: '香港：设有非固定花红的公司比例',
    source: { publisher: '香港人力资源管理学会 HKIHRM（The Standard 报道）', title: '2026 年薪酬趋势调查', url: 'https://www.thestandard.com.hk/news/article/343751/', date: '2026-10-22', grade: 'B' },
    note: '统计的是公司有没有这个制度，具体到你本人不一定拿得到；应届生第一年常按比例发或不发。',
    verify: { query: 'HKIHRM 2026 pay trend survey 83.9 percent non-fixed bonus 1.56 months', needles: ['83.9'] }
  },
  {
    id: 'hk.bonusMonths', path: ['work', 'hk', 'bonusMonths'], value: 1.56, status: 'sourced',
    label: '香港：符合资格员工平均花红（月薪倍数）',
    source: { publisher: '香港人力资源管理学会 HKIHRM（The Standard 报道）', title: '2026 年薪酬趋势调查', url: 'https://www.thestandard.com.hk/news/article/343751/', date: '2026-10-22', grade: 'B' },
    note: '资深员工平均 3.25 个月，拉高了平均数；应届生通常低于这个数。',
    verify: { query: 'HKIHRM 2026 pay trend survey 83.9 percent non-fixed bonus 1.56 months', needles: ['1.56'] }
  },
  {
    id: 'sz.raiseShare', path: ['work', 'sz', 'raiseShare'], value: 0.614, status: 'sourced',
    label: '深圳（大湾区内地城市）：加薪的机构比例',
    source: { publisher: '香港人力资源管理学会 × 中智（HR Online 报道）', title: '2025 年香港及大湾区薪酬趋势调查：大湾区 427 个机构', url: 'https://www.humanresourcesonline.net/2026-salary-outlook-hong-kong-macao-gba-employees-to-see-modest-pay-rises-chi', date: '2025-10-14', grade: 'B' },
    note: '这是 2025 年数据（19.9% 冻薪、18.7% 减薪），范围是大湾区内地九市，不是深圳单独统计。',
    verify: { query: '大湾区 薪酬趋势调查 61.4% 机构加薪 19.9% 冻薪', needles: ['61.4'] }
  },
  {
    id: 'sz.raiseMean', path: ['work', 'sz', 'raiseMean'], value: 0.042, status: 'sourced',
    label: '大湾区内地城市：平均加薪幅度',
    source: { publisher: '香港人力资源管理学会 × 中智（中国日报香港版报道）', title: '2026 年薪酬趋势调查：港澳 2.8%、内地城市 4.2%', url: 'https://www.chinadailyhk.com/hk/article/640104', date: '2026-09-24', grade: 'B' },
    note: '范围是大湾区内地城市整体，不是深圳单独统计。',
    verify: { query: 'Greater Bay Area pay raises 2026 mainland cities 4.2 percent Hong Kong 2.8 percent survey', needles: ['4.2'] }
  },
  {
    id: 'sz.bonusShare', path: ['work', 'sz', 'bonusShare'], value: 0.82, status: 'sourced',
    label: '大湾区内地城市：发年终奖的机构比例',
    source: { publisher: '香港人力资源管理学会 × 中智（HR Online 报道）', title: '2025 年香港及大湾区薪酬趋势调查', url: 'https://www.humanresourcesonline.net/2026-salary-outlook-hong-kong-macao-gba-employees-to-see-modest-pay-rises-chi', date: '2025-10-14', grade: 'B' },
    note: '这是 2024 年度的年终奖；范围是大湾区内地城市整体，17% 的机构没有年终奖。',
    verify: { query: '大湾区 薪酬趋势调查 年终奖 82% 机构 平均 1.7 个月', needles: ['82%'] }
  },
  {
    id: 'sz.bonusMonths', path: ['work', 'sz', 'bonusMonths'], value: 1.7, status: 'sourced',
    label: '大湾区内地城市：年终奖平均（基本薪酬倍数）',
    source: { publisher: '香港人力资源管理学会 × 中智（HR Online 报道）', title: '2025 年香港及大湾区薪酬趋势调查', url: 'https://www.humanresourcesonline.net/2026-salary-outlook-hong-kong-macao-gba-employees-to-see-modest-pay-rises-chi', date: '2025-10-14', grade: 'B' },
    note: '按基本薪酬计，我们用你填的税后月薪近似，所以会略偏低。',
    verify: { query: '大湾区 薪酬趋势调查 年终奖 82% 机构 平均 1.7 个月', needles: ['1.7'] }
  },
  {
    id: 'hk.unemployment', path: ['work', 'hk', 'unemployment'], value: 0.057, status: 'sourced',
    label: '香港：25–29 岁失业率',
    source: { publisher: '香港政府统计处（香港01 引述）', title: '2026 年 4–6 月 25–29 岁失业率 5.7%，整体 3.7%', url: 'https://global.hk01.com/研数所/60380082/25-29岁青年失业率5-7-疫后新高-初级大人投身哪行业失业率较高', date: '2026-07', grade: 'B' },
    note: '失业率是“某一时刻失业的人占比”，我们用它推算一年里平均有多少个月没工资。',
    verify: { query: '香港 25-29岁 失业率 5.7% 统计处 2026', needles: ['5.7'] }
  },
  {
    id: 'sz.unemployment', path: ['work', 'sz', 'unemployment'], value: 0.071, status: 'sourced',
    label: '内地：25–29 岁城镇劳动力失业率（不含在校生）',
    source: { publisher: '国家统计局（澎湃新闻报道）', title: '2026 年 6 月分年龄组失业率：25–29 岁 7.1%', url: 'https://www.thepaper.cn/newsDetail_forward_33621182', date: '2026-07-20', grade: 'B' },
    note: '这是全国数据，国家统计局没有公布深圳的分年龄失业率；一线城市实际可能不同。',
    verify: { query: '国家统计局 2026年6月 25-29岁劳动力失业率 7.1%', needles: ['7.1'] }
  },
  {
    id: 'hk.taxFirstInstalment', path: ['tax', 'hkFirstInstalment'], value: 0.75, status: 'rule',
    label: '香港薪俸税：第一期（1 月）占暂缴税比例',
    source: { publisher: '香港法律资讯中心 CLIC / 税务局', title: '薪俸税分两期缴：1 月前 75%，4 月前 25%', url: 'https://clic.org.hk/en/topics/taxation/salaries_tax/how_to_compute_salaries_tax/q4', date: '2026', grade: 'B' },
    note: '首年上班的人第一张税单通常还带着“上年度实缴税”，可能接近两倍，模型没区分。',
    verify: { query: 'Hong Kong salaries tax first instalment January 75% provisional second instalment April 25%', needles: ['75%'] }
  },
  {
    id: 'hk.moving', path: ['moving', 'hk'], value: 2.5, status: 'rule',
    label: '香港搬家一次性成本（月租倍数）',
    source: null,
    note: '2 个月押金 + 半个月中介费，是租房惯例，不是统计数字。'
  },
  {
    id: 'sz.moving', path: ['moving', 'sz'], value: 1.5, status: 'rule',
    label: '深圳搬家比不搬多花（月租倍数）',
    source: null,
    note: '押一付三：1 个月押金 + 半个月中介费，另外多交的租金之后两个月抵回。租房惯例，不是统计数字。'
  },
  {
    id: 'assumed.spellMonths', path: ['assumed', 'spellMonths'], value: 2, status: 'assumed',
    label: '一次失业平均持续的月数',
    source: null,
    note: '我们没找到可靠统计，先设 2 个月。这个数只决定“失业来一次扣几个月”，不改变一年平均失业月数（那个由失业率决定）。'
  },
  {
    id: 'assumed.spread', path: ['assumed', 'spread'], value: [0.5, 1.5], status: 'assumed',
    label: '加薪幅度、奖金月数在平均值上下的离散范围（倍数）',
    source: null,
    note: '统计只给了平均数，没给分布，所以我们设成平均值的 0.5–1.5 倍均匀分布。它决定图上阴影带的宽窄，是我们的设定。'
  },
  {
    id: 'ref.hkWageIndex', path: null, value: 0.034, status: 'ref',
    label: '对照：香港名义工资指数同比（2026 年 3 月）',
    source: { publisher: '香港政府统计处', title: '工资及薪金按年变动', url: 'https://gia.info.gov.hk/general/202606/26/P2026062600396_548364_1_1782453216403.pdf', date: '2026-06-26', grade: 'A' },
    note: '官方口径 +3.4%，比民间调查的 2.8% 高一点；两个都放出来，不替你挑。',
    verify: { query: '统计处 工资及薪金 名义工资指数 按年变动 2026年3月', needles: ['3.4'] }
  },
  {
    id: 'ref.jobsdb', path: null, value: 0.46, status: 'ref',
    label: '对照：香港雇主提供“双粮”的比例',
    source: { publisher: 'Jobsdb by SEEK（HR Online 报道）', title: '2027 Hiring, Compensation and Benefits Survey', url: 'https://www.humanresourcesonline.net/hong-kong-employees-can-expect-an-average-1-44-salary-increase-in-2027', date: '2026-10-29', grade: 'B' },
    note: '另一份调查：46% 雇主发双粮、73% 发花红、合计 80%，平均 1.34 个月。比上面的数字低，说明年终钱不是人人都有。',
    verify: { query: 'Jobsdb 2027 hiring compensation benefits survey Hong Kong bonus double pay 46%', needles: ['46%'] }
  },
  // Salary yardsticks: shown so users can sanity-check the starting numbers they type. They never feed the simulation.
  {
    id: 'ref.hkWage2534', path: null, value: 22900, display: 'HK$22,900 / 月', status: 'ref',
    label: '对照：香港 25–34 岁雇员每月工资中位数（2025 年 5–6 月）',
    source: { publisher: '香港政府统计处', title: '2025 年收入及工时按年统计调查', url: 'https://gia.info.gov.hk/general/202603/23/P2026032300367_536832_1_1774250206149.pdf', date: '2026-03-23', grade: 'A' },
    note: '中位数是“一半人比它高、一半人比它低”，不是应届生起薪；同一份调查里全体雇员中位数是 21,200，金融及保险业是 34,000。',
    verify: { query: '统计处 2025年5月至6月 雇员每月工资中位数 25-34岁 22,900', needles: ['22,900'] }
  },
  {
    id: 'ref.szAvgWage', path: null, value: 193881, display: '约 16,157 元 / 月（年均 193,881 元）', status: 'ref',
    label: '对照：深圳城镇非私营单位在岗职工平均工资（2025 年）',
    source: { publisher: '深圳市统计局', title: '2025 年深圳市城镇单位就业人员年平均工资情况', url: 'https://www.sz.gov.cn/cn/xxgk/zfxxgj/tjsj/tjgb/content/post_12907800.html', date: '2026-07-24', grade: 'A' },
    note: '这是“平均数”，会被高薪行业拉高；也是税前。私营单位口径更低（年均 99,220 元），应届生一般低于全市平均。',
    verify: { query: '深圳市统计局 2025年深圳市城镇单位就业人员年平均工资情况 193881', needles: ['193881'] }
  },
  // The page opens with example numbers so the charts are not empty. They are ours, and the UI must say so.
  {
    id: 'assumed.startValues', path: null, value: 0, display: '香港：月薪 HK$25,000、房租 HK$9,000；深圳：月薪 ¥18,000、房租 ¥3,500', status: 'assumed',
    label: '页面一打开时的“示范”月薪和房租',
    note: '这是我们为了让图表不空着而设的起点，没有统计来源，也不代表你能拿到的价格。请改成你自己的 offer 和真实房租；也可以点“让知乎帮我查”看别人怎么说。房租目前没有可靠的公开统计可引用，所以只能由你来填。'
  }
];

export function buildParams(entries = SIM_ENTRIES) {
  const out = { work: { hk: {}, sz: {} }, tax: {}, moving: {}, assumed: {} };
  for (const e of entries) {
    if (!e.path) continue;
    let node = out;
    for (const key of e.path.slice(0, -1)) node = node[key] ??= {};
    node[e.path[e.path.length - 1]] = e.value;
  }
  return out;
}

export const SIM_PARAMS = buildParams();
export const SIM_AS_OF = '2026-12-05';

const pct = (v, d = 1) => `${(v * 100).toFixed(d).replace(/\.0$/, '')}%`;

/** The plain-language assumption list shown under the chart, generated from the numbers actually used. */
export function assumptionLines(p = SIM_PARAMS) {
  const hk = p.work.hk, sz = p.work.sz, [lo, hi] = p.assumed.spread;
  return [
    `香港薪俸税分两期缴：1 月约 ${pct(p.tax.hkFirstInstalment, 0)}，4 月约 ${pct(1 - p.tax.hkFirstInstalment, 0)}。税务局的规则，不是估计。`,
    `加薪：香港 ${pct(hk.raiseShare)} 的公司今年加薪、平均 ${pct(hk.raiseMean)}；大湾区内地城市 ${pct(sz.raiseShare)} 的机构加薪、平均 ${pct(sz.raiseMean)}。幅度按平均值的 ${lo}–${hi} 倍随机。`,
    `年终奖：香港 ${pct(hk.bonusShare)} 的公司设花红、平均 ${hk.bonusMonths} 个月；大湾区内地城市 ${pct(sz.bonusShare)} 的机构发年终奖、平均 ${sz.bonusMonths} 个月。这是公司比例，不等于你一定拿到，也没区分应届生；统一放在 1 月。`,
    `失业空窗：香港 25–29 岁失业率 ${pct(hk.unemployment)}，内地同龄 ${pct(sz.unemployment)}。我们按“一年平均空窗月数 = 失业率 × 12”来抽，一次空窗设 ${p.assumed.spellMonths} 个月（这个长度是我们设的）。`,
    `搬家：香港 2 个月押金加半个月中介费；深圳押一付三，比不搬多花 1 个月押金加半个月中介费，之后两个月不用交租。这是租房惯例，用的是你填的房租。`,
    '旅行、回家、人情、聚餐、买电子产品这些，没有可靠统计能代表你，所以模型里一概不预设。请在“我的账本”里记你自己的；没记就不会扣。',
    '没算物价上涨、租金上涨和投资收益；加薪按名义数字加，所以实际会比图上更紧一点。',
    '奖金按税后月薪的倍数算：香港按你的平均税率扣税，深圳按年终奖单独计税的规则扣。调薪直接加在到手工资上，没再扣税。',
    '跨境路径只算了香港薪俸税；若被认定为内地税收居民可能还要补税。'
  ];
}
