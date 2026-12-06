import {monthlyAverage} from './ledger.mjs'
import {estimateDeductions} from './tax.mjs'

export const PATH_IDS = ['hk','sz','cross']
export const BUDGET_FIELDS = ['salary','rent','other','deductions','travel','rate','minutes']
export function defaultBudget(){
  return {
    paths:[
      {id:'hk',salary:25000,rent:9000,other:5500,deductions:1800,travel:600,rate:.92,minutes:60},
      {id:'sz',salary:18000,rent:3500,other:4000,deductions:1800,travel:400,rate:1,minutes:50},
      {id:'cross',salary:25000,other:4800,deductions:1800,travel:2400,rate:.92,minutes:180}
    ],
    autoDeductions:{hk:true,sz:true,cross:true},editedSalaries:[]
  }
}

export function legacyWeight(profile,answers=[]){
  const weight=profile?.weight
  if(Number.isInteger(weight)&&weight>=0&&weight<=100)return weight
  if(answers[3]==='生活质量')return 25
  return ['希望积累储蓄','需要尽快经济独立'].includes(answers[2])?75:50
}

export const currentPath = profile => ({'香港/香港':'hk','深圳/深圳':'sz','香港/深圳':'cross'})[profile?.work+'/'+profile?.home]
export const sharedPath = id => ({hk:'cross',cross:'hk'})[id]

export function pathSalary(path, paths, profile, editedSalaries) {
  const current=currentPath(profile), shared=sharedPath(current)
  if(path.id===shared&&editedSalaries.includes(path.id))return path.salary
  if(path.id!==current&&path.id!==shared)return path.salary
  if(profile.currency==='USD')return profile.salary*7.2/(path.currency==='HKD'?path.rate:1)
  if(profile.currency===path.currency)return profile.salary
  return path.currency==='HKD'?profile.salary/path.rate:profile.salary*paths[0].rate
}

export function comparisonPaths(budget, profile, items) {
  const paths=budget.paths.map(p=>({...p,currency:p.id==='sz'?'RMB':'HKD'}))
  return paths.map(p=>{
    const salary=pathSalary(p,paths,profile,budget.editedSalaries)
    const {expense,income}=monthlyAverage(items,p.id)
    const rate=p.rate
    return {...p,salary:salary+income/rate,other:p.other+expense/rate,
      deductions:budget.autoDeductions[p.id]?Math.round(estimateDeductions(p.id,salary).monthly):p.deductions,
      rent:p.id==='cross'?paths[1].rent/p.rate:p.rent}
  })
}
