'use strict';
const { SearchError } = require('./zhihu');
const {wallet,fingerprint}=require('./pet-wallet');
const tags = ['求职', '通勤', '住房', '身份', '税务', '生活'];

async function fetchHotList() {
  const key = process.env.ZHIHU_API_KEY?.trim();
  if (!key) throw new SearchError('尚未配置知乎热榜密钥', 503);
  const response = await fetch('https://developer.zhihu.com/api/v1/content/hot_list?Limit=30', {
    headers: {Authorization: 'Bearer ' + key, 'X-Request-Timestamp': String(Math.floor(Date.now()/1000))},
    redirect: 'error', signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new SearchError('知乎热榜暂时无法获取', 502);
  const body = await response.json();
  if (body.Code !== 0 || !Array.isArray(body.Data?.Items)) throw new SearchError('知乎未返回有效榜单', 502);
  return body.Data.Items;
}

function hotListReader(fetchItems = fetchHotList, clock = Date.now) {
  let cached, pending, next = 0, failure;
  return async function read() {
    if (clock() >= next && !pending) {
      pending = (async () => {
        try {
          const raw = await fetchItems();
          const items = raw.flatMap((item, index) => {
            const title = item?.Title?.trim();
            if (!title || !URL.canParse(item.Url)) return [];
            const url = new URL(item.Url);
            if (url.protocol !== 'https:' || url.username || url.password || !/(^|\.)zhihu\.com$/i.test(url.hostname)) return [];
            const summary = String(item.Summary || '').slice(0, 240);
            return [{rank:index+1,title,url:url.href,summary,
              bayArea:/湾区|灣區|香港|深圳|广州|廣州|澳门|澳門|珠海|佛山|东莞|東莞|惠州|中山|江门|江門|肇庆|肇慶|深港/.test(title+' '+summary)}];
          });
          cached = {items, updatedAt:new Date(clock()).toISOString()};
          next = clock() + 30*60000;
          failure = null;
        } catch (e) {
          failure = e instanceof SearchError ? e : new SearchError('知乎热榜连接失败',502);
          next = clock() + 30000;
        }
      })().finally(() => { pending = null; });
    }
    if (pending) await pending;
    if (!cached) throw failure;
    return {...cached, stale:Boolean(failure)};
  };
}

function meaningful(text){return [...text.normalize('NFKC').replace(/[^\p{L}\p{N}]/gu,'')].length>=10&&new Set(text.replace(/\s/g,'')).size>=5;}
function questionWall(db) {
  db.exec('CREATE TABLE IF NOT EXISTS wall_questions (id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, text TEXT NOT NULL, tag TEXT NOT NULL, created TEXT NOT NULL)');
  db.exec('CREATE TABLE IF NOT EXISTS wall_answers (id INTEGER PRIMARY KEY AUTOINCREMENT, question INTEGER NOT NULL, uid INTEGER NOT NULL, text TEXT NOT NULL, created TEXT NOT NULL, UNIQUE(question,uid)); CREATE INDEX IF NOT EXISTS wall_answers_question ON wall_answers(question,id);');
  const w=wallet(db);
  return {
    answers(uid,id,before=Number.MAX_SAFE_INTEGER){
      if(!Number.isSafeInteger(id)||!Number.isSafeInteger(before)||before<1)throw new SearchError('参数无效',400);
      if(!db.prepare('SELECT 1 FROM wall_questions WHERE id=?').get(id))throw new SearchError('问题不存在',404);
      return db.prepare('SELECT id,text,created,uid=? AS mine FROM wall_answers WHERE question=? AND id<? ORDER BY id DESC LIMIT 20').all(uid??0,id,before).map(a=>({...a,mine:Boolean(a.mine)}));
    },
    answer(uid,input){
      if(!uid)throw new SearchError('请先登录',401);
      const id=input?.id,text=typeof input?.text==='string'?input.text.trim():'';
      if(!Number.isSafeInteger(id)||!text||text.length>1000)throw new SearchError('回答限 1–1000 字',400);
      return w.atomic(()=>{
       const q=db.prepare('SELECT uid FROM wall_questions WHERE id=?').get(id);
       if(!q)throw new SearchError('问题不存在',404);
       if(String(q.uid)===String(uid))throw new SearchError('不能回答自己的问题',400);
       if(db.prepare('SELECT 1 FROM wall_answers WHERE question=? AND uid=?').get(id,uid))throw new SearchError('每个问题只能回答一次',409);
       const created=new Date().toISOString();
       const row=db.prepare('INSERT INTO wall_answers(question,uid,text,created) VALUES(?,?,?,?)').run(id,uid,text,created);
       const reward=meaningful(text)?w.grant(uid,'answer',fingerprint(text)):{amount:0,reason:'short',wallet:w.state(uid)};
       return {id:Number(row.lastInsertRowid),text,created,mine:true,reward};
      });
    },
    list(uid, before = Number.MAX_SAFE_INTEGER) {
      if (!Number.isSafeInteger(before) || before < 1) throw new SearchError('分页参数无效',400);
      return db.prepare('SELECT id,text,tag,created,uid=? AS mine,(SELECT COUNT(*) FROM wall_answers WHERE question=wall_questions.id) AS answerCount FROM wall_questions WHERE id < ? ORDER BY id DESC LIMIT 20')
        .all(uid ?? 0, before).map(row => ({...row,mine:Boolean(row.mine)}));
    },
    publish(uid, input) {
      if (!uid) throw new SearchError('请先登录再发布问题',401);
      const text = typeof input?.text === 'string' ? input.text.trim() : '';
      const tag = input?.tag ?? '';
      if (!text || text.length > 240 || (tag !== '' && !tags.includes(tag))) throw new SearchError('问题限 1–240 字，请使用列表中的标签',400);
      // Anti-spam: at most 5 questions per account in any 10 minutes.
      const since = new Date(Date.now() - 10*60000).toISOString();
      if (db.prepare('SELECT COUNT(*) AS n FROM wall_questions WHERE uid=? AND created>?').get(uid,since).n >= 5)
        throw new SearchError('发布太频繁，请 10 分钟后再试',429);
      const created = new Date().toISOString();
      return w.atomic(()=>{
       const result=db.prepare('INSERT INTO wall_questions(uid,text,tag,created) VALUES(?,?,?,?)').run(uid,text,tag,created);
       const reward=meaningful(text)?w.grant(uid,'post',fingerprint(text)):{amount:0,reason:'short',wallet:w.state(uid)};
       return {id:Number(result.lastInsertRowid),text,tag,created,mine:true,answerCount:0,reward};
      });
    },
    withdraw(uid, id) {
      if (!uid) throw new SearchError('请先登录',401);
      return w.atomic(()=>{
       if (!Number.isSafeInteger(id) || !db.prepare('DELETE FROM wall_questions WHERE id=? AND uid=?').run(id,uid).changes)throw new SearchError('找不到可撤回的问题',404);
       db.prepare('DELETE FROM wall_answers WHERE question=?').run(id);
      });
    }
  };
}

const readHot = hotListReader();
let wall;
async function discover(req,res,url,json) {
  const route = url.pathname;
  if (req.method === 'GET' && route === '/api/discover/hot') return json(res,200,await readHot());
  const {database,sessionUser} = require('./accounts');
  wall ??= questionWall(database());
  const uid = sessionUser(req)?.id;
  if (route === '/api/discover/questions' && req.method === 'GET') {
    const before = url.searchParams.get('before');
    return json(res,200,{items:wall.list(uid,before === null ? undefined : Number(before))});
  }
  if(req.method==='GET'&&route==='/api/discover/answers'){
    const before=url.searchParams.get('before');
    return json(res,200,{items:wall.answers(uid,Number(url.searchParams.get('id')),before===null?undefined:Number(before))});
  }
  if (req.method !== 'POST' || !['/api/discover/questions','/api/discover/withdraw','/api/discover/answers'].includes(route)) return json(res,404,{error:'未知操作'});
  if (!uid) return json(res,401,{error:'请先登录'});
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') return json(res,415,{error:'请使用 JSON 请求'});
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > 4096) return json(res,413,{error:'问题过长'});
    chunks.push(chunk);
  }
  const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (route.endsWith('/withdraw')) {
    wall.withdraw(uid,data?.id);
    return json(res,200,{ok:true});
  }
  if(route.endsWith('/answers'))return json(res,201,wall.answer(uid,data));
  return json(res,201,wall.publish(uid,data));
}
module.exports = {discover,hotListReader,questionWall};
