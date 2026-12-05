const fields={salary:'工资',rent:'租金',other:'其他月支出'}
const filters={
  invalidLink:'链接无效',missingLink:'缺少链接',duplicate:'重复结果',
  invalidItem:'条目格式不完整',overLimit:'超出本次检索上限'
}
const failures={
  not_configured:'未配置知乎密钥',rate_limited:'请求被限流',
  upstream_failed:'知乎请求失败或超时',invalid_request:'检索参数无效',
  unauthorized:'请求未获授权',preview_failed:'预算预览生成失败'
}

export function describeBudgetSearch(record){
  if(record.status==='empty'){
    if(record.returnedCount!==0)return '可用结果为 0，未记录过滤详情'
    return record.emptyReason?'知乎未返回结果：'+record.emptyReason:'知乎未返回结果'
  }
  const dropped=Object.entries(filters)
    .filter(([key])=>record.filterCounts?.[key]>0)
    .map(([key,label])=>`${record.filterCounts[key]} 条${label}`)
    .join('，')
  if(record.status==='filtered'){
    return `知乎返回 ${record.returnedCount} 条，全部被过滤：${dropped}`
  }
  const prefix=dropped
    ?`知乎返回 ${record.returnedCount} 条，过滤 ${dropped}；剩余 ${record.retrievedCount} 条中，`
    :`找到 ${record.retrievedCount} 条案例，`
  const reason=record.reasons?.join('、')||'未提取到符合条件的月度金额'
  if(record.status==='read_only')return prefix+'全部仅供阅读，'+reason
  if(record.status==='preview_ready'){
    const available=record.fields?.map(key=>fields[key]).filter(Boolean).join('、')
    const references=`${record.referenceCount} 条仅供阅读`
    const explanation=record.referenceCount&&record.reasons?.length?`（${reason}）`:''
    return prefix+references+explanation+`，${record.fillableCount} 条已生成预算预览`+
      (available?'，可填'+available:'')
  }
  return failures[record.status]||'暂时无法确认结果'
}
