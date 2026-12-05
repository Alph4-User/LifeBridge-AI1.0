export function projectCashFlow(monthly, expense) {
  return Array.from({length:12}, (_, index)=>{
    const month=index+1;
    return {
      month,
      net:monthly-(expense?.month===month?expense.amount:0),
      cumulative:monthly*month-(expense && expense.month<=month?expense.amount:0)
    };
  });
}

/* User-defined scenarios, never random forecasts. Amounts are net RMB changes. */
export function projectScenario(monthly,expense,events=[],sensitivity=0){
  if(!Number.isFinite(monthly))throw new TypeError('Invalid monthly balance');
  const base=projectCashFlow(monthly,expense);
  const valid=events.filter(e=>e.enabled===true&&['income','expense','recurring-income','recurring-expense'].includes(e.kind)&&Number.isInteger(e.month)&&e.month>=1&&e.month<=12&&(!e.kind.startsWith('recurring-')||e.endMonth===undefined||(Number.isInteger(e.endMonth)&&e.endMonth>=e.month&&e.endMonth<=12))&&Number.isFinite(e.amount)&&e.amount>0&&e.amount<=1e9);
  const margin=Number.isFinite(sensitivity)?Math.min(1e9,Math.max(0,sensitivity)):0;
  let cumulative=0;
  return base.map(row=>{
    const changes=valid.filter(e=>e.kind.startsWith('recurring-')?e.month<=row.month&&row.month<=(e.endMonth??12):e.month===row.month);
    const delta=changes.reduce((sum,e)=>sum+(e.kind.endsWith('expense')?-e.amount:e.amount),0);
    const net=row.net+delta;
    cumulative+=net;
    return {...row,net,cumulative,baseline:monthly*row.month,delta,low:cumulative-margin*row.month,high:cumulative+margin*row.month,
      markers:[...(expense?.month===row.month?[{name:expense.name||'一次性支出',direction:-1}]:[]),...valid.filter(e=>e.month===row.month).map(e=>({name:e.name,direction:e.kind.endsWith('expense')?-1:1}))]};
  });
}

// Illustrative uncertainty, not a market forecast. Every phase is symmetric by default:
// the base line is "same budget every month", and the optimistic / conservative band widens
// with the square root of time (independent monthly surprises), instead of drifting upward.
// Users can still skew a phase by editing its up/down multipliers.
export const FORECAST_PHASES=[
 {month:1,name:'适应期',base:0,up:1,down:1},
 {month:2,name:'适应期',base:0,up:1,down:1},
 {month:3,name:'适应期',base:0,up:1,down:1},
 {month:4,name:'稳定期',base:0,up:1,down:1},
 {month:5,name:'稳定期',base:0,up:1,down:1},
 {month:6,name:'稳定期',base:0,up:1,down:1},
 {month:7,name:'发展期',base:0,up:1,down:1},
 {month:8,name:'发展期',base:0,up:1,down:1},
 {month:9,name:'发展期',base:0,up:1,down:1},
 {month:10,name:'调整期',base:0,up:1,down:1},
 {month:11,name:'调整期',base:0,up:1,down:1},
 {month:12,name:'调整期',base:0,up:1,down:1}
];
export function projectPhasedForecast(monthly,margin,phases=FORECAST_PHASES){
 if(!Number.isFinite(monthly))throw new TypeError('Invalid monthly balance');
 const m=Number.isFinite(margin)?Math.max(0,Math.min(margin,1e9)):0;
 let cumulative=0,upVar=0,downVar=0;
 return FORECAST_PHASES.map((fallback,i)=>{
  const p=phases[i]||fallback;
  const valid=(v,d,min,max)=>Number.isFinite(v)&&v>=min&&v<=max?v:d;
  const delta=valid(p.base,0,-1e9,1e9),up=valid(p.up,fallback.up,0,10),down=valid(p.down,fallback.down,0,10);
  const net=monthly+delta,highNet=net+m*up,lowNet=net-m*down;
  cumulative+=net;upVar+=(m*up)**2;downVar+=(m*down)**2;
  return {month:i+1,phase:fallback.name,net,highNet,lowNet,cumulative,high:cumulative+Math.sqrt(upVar),low:cumulative-Math.sqrt(downVar),baseline:monthly*(i+1),delta,up,down};
 });
}
