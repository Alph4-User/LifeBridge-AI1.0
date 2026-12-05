export const diagnosticLabels={zhihu:'知乎站内搜索',global:'全网搜索',zhida:'知乎直答'}

export function diagnosticResult(name,result){
 if(result.status!=='ok')return '失败：'+(result.error||'请求失败')
 if(name==='zhida')return '已连通，收到有效回复'
 return '已连通，返回 '+result.count+' 条'
}
