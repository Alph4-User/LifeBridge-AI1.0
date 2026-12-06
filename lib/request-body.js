'use strict';
const {SearchError}=require('./zhihu');

async function readBody(req,limit,tooLarge='请求过大'){
 const chunks=[];
 let size=0;
 for await(const chunk of req.iterator({destroyOnReturn:false})){
  size+=chunk.length;
  if(size>limit){
   req.resume();
   throw new SearchError(tooLarge,413);
  }
  chunks.push(chunk);
 }
 return Buffer.concat(chunks,size).toString('utf8');
}

module.exports={readBody};
