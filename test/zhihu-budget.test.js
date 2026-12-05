'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {budgetQuery,budgetCases,budgetResults}=require('../lib/zhihu-budget');

test('参考预算仅检索职业、阶段与路径城市',()=>{
  const query=budgetQuery({career:'会计',stage:'正在找工作',path:'sz',salary:27300,email:'ignored'});
  assert.equal(query,'会计 正在找工作 深圳工作 深圳居住 月薪 月租 实际开销');
  assert.throws(()=>budgetQuery({career:'name@example.test',path:'sz'}));
});

test('只带入同一原帖明确写出的月度金额、币种及口径',()=>{
  const post={Title:'深圳会计试算',Url:'https://www.zhihu.com/question/1/answer/2',CreateTime:1704067200};
  const [result]=budgetCases([{...post,ContentText:'月薪到手人民币 12,000，月租 0.4 万元人民币。'}],'sz');
  assert.equal(result.date,'2024-01-01');
  assert.deepEqual(Object.keys(result.fields),['salary','rent']);
  assert.equal(result.fields.salary.basis,'net');
  assert.equal(result.fields.salary.amount,12000);
  assert.equal(result.fields.rent.amount,4000);
  const [unknown]=budgetCases([{...post,ContentText:'月薪人民币 13000。月租人民币 3000 至 4000。'}],'sz');
  assert.equal(unknown.fields.salary.basis,'unknown');
  assert.equal(unknown.fields.rent,undefined);
  assert.deepEqual(budgetCases([{...post,ContentText:'月薪 13000。每月开销不详，押金人民币 6000。'}],'sz'),[]);
  assert.deepEqual(budgetCases([{...post,ContentText:'月薪人民币 13000。'}],'cross'),[]);
});

test('检索总数涵盖可填案例和仅供阅读的原帖，空结果独立呈现',()=>{
  const post={Title:'深圳生活',Url:'https://www.zhihu.com/question/1/answer/2',ContentText:'月租人民币 3000。'};
  const reference={...post,Url:'https://www.zhihu.com/question/1/answer/3',ContentText:'换房后房租涨了300。'};
  const mixed=budgetResults([post,reference],'sz');
  assert.equal(mixed.retrievedCount,2);
  assert.equal(mixed.cases.length,1);
  assert.deepEqual(mixed.references,[{title:reference.Title,url:reference.Url,excerpt:reference.ContentText}]);
  const only=budgetResults([reference],'sz');
  assert.equal(only.retrievedCount,1);
  assert.equal(only.cases.length,0);
  assert.deepEqual(budgetResults([],'sz'),{retrievedCount:0,cases:[],references:[]});
});
