'use strict';
const { SearchError } = require('./zhihu');
const {wallet,fingerprint}=require('./pet-wallet');
const tags = ['求职', '通勤', '住房', '身份', '税务', '生活'];
// Circles group people by their situation (the "who"), tags group posts by topic (the "what").
const CIRCLES = [
  {id:'hk-grads', name:'港校应届生', intro:'马上毕业或刚毕业的港校同学：留港、回深还是继续读，先聊聊。'},
  {id:'hk-work', name:'在港工作', intro:'已经在香港上班的人：房租、税、续签、跳槽，说说真实情况。'},
  {id:'sz-return', name:'回深发展', intro:'回深圳工作或打算回来的人：求职、落户、薪资、生活成本。'},
  {id:'cross-border', name:'跨境通勤', intro:'住深圳、在香港上班的人：口岸、时间、交通、税务。'},
  {id:'study', name:'升学深造', intro:'读研、读博、换专业的人：申请、奖学金、毕业后去向。'},
  {id:'startup', name:'湾区创业', intro:'在湾区创业或做自由职业的人：注册、政策、资源、合伙。'}
];
const circleIds = new Set(CIRCLES.map(c => c.id));
// Posts show a stable pseudonym, never the account email or id.
const HANDLE_A = ['海风','晨光','夜航','山岚','潮汐','灯塔','云帆','星河','暖茶','青柠','绿皮','早班'];
const HANDLE_B = ['小鲸','海鸥','白鹭','渔火','船长','旅人','信使','风筝','猫猫','松鼠','列车','书签'];
function handleFor(uid){
  const h = require('node:crypto').createHash('sha256').update('lb-handle:' + uid).digest();
  return HANDLE_A[h[0] % HANDLE_A.length] + HANDLE_B[h[1] % HANDLE_B.length] + '·' + h.subarray(2, 3).toString('hex');
}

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

// Hand-picked search angles per circle: posts where people share worries and support each other.
const FEED_QUERIES = {
  '': '求职焦虑 互相鼓励 经验分享',
  'hk-grads': '香港毕业生 求职 迷茫 经验',
  'hk-work': '香港打工 压力 职场 经验',
  'sz-return': '回深圳 求职 焦虑 经验',
  'cross-border': '深港跨境 上班 通勤 经验',
  'study': '读研还是工作 迷茫 过来人',
  'startup': '湾区创业 经验 心态'
};
function zhihuFeedReader(searchFn, clock = Date.now) {
  const cache = new Map();
  return async function read(circle = '') {
    if (!Object.hasOwn(FEED_QUERIES, circle)) throw new SearchError('没有这个圈子', 400);
    const hit = cache.get(circle);
    if (hit && clock() < hit.next) return hit.data;
    try {
      const result = await searchFn('zhihu', FEED_QUERIES[circle], { count: 8 });
      const items = result.items.flatMap(it => {
        let u; try { u = new URL(it.Url); } catch { return []; }
        if (u.protocol !== 'https:' || !/(^|\.)zhihu\.com$/i.test(u.hostname)) return [];
        const title = it.Title.replace(/\s+/g, ' ').trim();
        const body = String(it.ContentText || '').replace(/\s+/g, ' ').trim();
        if (!title && !body) return [];
        return [{ title: title || body.slice(0, 40), excerpt: body.slice(0, 110) + (body.length > 110 ? '…' : ''), url: u.href, votes: it.VoteUpCount, comments: it.CommentCount }];
      }).slice(0, 6);
      const data = { items, updatedAt: new Date(clock()).toISOString(), circle };
      cache.set(circle, { data, next: clock() + 30 * 60000 });
      return data;
    } catch (e) {
      if (hit) return { ...hit.data, stale: true };               // keep showing the last good list
      cache.set(circle, { data: { items: [], updatedAt: null, circle, unavailable: true }, next: clock() + 60000 });
      throw e instanceof SearchError ? e : new SearchError('知乎精选暂时拉不到', 502);
    }
  };
}

function meaningful(text){return [...text.normalize('NFKC').replace(/[^\p{L}\p{N}]/gu,'')].length>=10&&new Set(text.replace(/\s/g,'')).size>=5;}
function questionWall(db) {
  db.exec('CREATE TABLE IF NOT EXISTS wall_questions (id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, text TEXT NOT NULL, tag TEXT NOT NULL, created TEXT NOT NULL)');
  db.exec('CREATE TABLE IF NOT EXISTS wall_answers (id INTEGER PRIMARY KEY AUTOINCREMENT, question INTEGER NOT NULL, uid INTEGER NOT NULL, text TEXT NOT NULL, created TEXT NOT NULL, UNIQUE(question,uid)); CREATE INDEX IF NOT EXISTS wall_answers_question ON wall_answers(question,id);');
  if (!db.prepare('PRAGMA table_info(wall_questions)').all().some(c => c.name === 'circle')) db.exec("ALTER TABLE wall_questions ADD COLUMN circle TEXT NOT NULL DEFAULT ''");
  db.exec('CREATE TABLE IF NOT EXISTS wall_likes (question INTEGER NOT NULL, uid INTEGER NOT NULL, created TEXT NOT NULL, UNIQUE(question,uid))');
  if (!db.prepare('PRAGMA table_info(wall_questions)').all().some(c => c.name === 'title')) db.exec("ALTER TABLE wall_questions ADD COLUMN title TEXT NOT NULL DEFAULT ''");
  // Comments replace one-answer-per-person: anyone may reply several times, including the author, and reply to a specific comment.
  db.exec('CREATE TABLE IF NOT EXISTS wall_comments (id INTEGER PRIMARY KEY AUTOINCREMENT, question INTEGER NOT NULL, uid INTEGER NOT NULL, text TEXT NOT NULL, created TEXT NOT NULL, reply_to INTEGER); CREATE INDEX IF NOT EXISTS wall_comments_question ON wall_comments(question,id);');
  if (!db.prepare('SELECT 1 FROM wall_comments LIMIT 1').get()) db.exec('INSERT INTO wall_comments(question,uid,text,created) SELECT question,uid,text,created FROM wall_answers ORDER BY id');
  const w=wallet(db);
  const commentRows=(uid,rows,authorUid)=>rows.map(r=>({id:r.id,text:r.text,created:r.created,handle:handleFor(r.uid),isAuthor:String(r.uid)===String(authorUid),mine:String(r.uid)===String(uid??0),replyTo:r.reply_to?{id:r.reply_to,handle:r.reply_handle_uid?handleFor(r.reply_handle_uid):''}:null}));
  const fetchComments=(uid,id,after,limit)=>{
    const q=db.prepare('SELECT uid FROM wall_questions WHERE id=?').get(id);
    if(!q)throw new SearchError('帖子不存在',404);
    const rows=db.prepare('SELECT c.id,c.uid,c.text,c.created,c.reply_to,(SELECT uid FROM wall_comments WHERE id=c.reply_to) AS reply_handle_uid FROM wall_comments c WHERE c.question=? AND c.id>? ORDER BY c.id ASC LIMIT ?').all(id,after,limit);
    return commentRows(uid,rows,q.uid);
  };
  return {
    circles(){
      const counts = new Map(db.prepare("SELECT circle, COUNT(*) AS n FROM wall_questions WHERE circle<>'' GROUP BY circle").all().map(r => [r.circle, r.n]));
      return CIRCLES.map(c => ({...c, posts: counts.get(c.id) || 0}));
    },
    like(uid,id){
      if(!uid)throw new SearchError('请先登录',401);
      if(!Number.isSafeInteger(id))throw new SearchError('参数无效',400);
      const q=db.prepare('SELECT uid FROM wall_questions WHERE id=?').get(id);
      if(!q)throw new SearchError('帖子不存在',404);
      if(String(q.uid)===String(uid))throw new SearchError('不能给自己的帖子点“有用”',400);
      const removed=db.prepare('DELETE FROM wall_likes WHERE question=? AND uid=?').run(id,uid).changes;
      if(!removed)db.prepare('INSERT INTO wall_likes(question,uid,created) VALUES(?,?,?)').run(id,uid,new Date().toISOString());
      return {liked:!removed,likeCount:db.prepare('SELECT COUNT(*) AS n FROM wall_likes WHERE question=?').get(id).n};
    },
    comments(uid,id,after=0){
      if(!Number.isSafeInteger(id)||!Number.isSafeInteger(after)||after<0)throw new SearchError('参数无效',400);
      return fetchComments(uid,id,after,50);
    },
    comment(uid,input){
      if(!uid)throw new SearchError('请先登录',401);
      const id=input?.id,text=typeof input?.text==='string'?input.text.trim():'';
      const replyTo=input?.replyTo==null?null:input.replyTo;
      if(!Number.isSafeInteger(id)||!text||text.length>1000)throw new SearchError('回复限 1–1000 字',400);
      if(replyTo!==null&&!Number.isSafeInteger(replyTo))throw new SearchError('参数无效',400);
      const since=new Date(Date.now()-10*60000).toISOString();
      if(db.prepare('SELECT COUNT(*) AS n FROM wall_comments WHERE uid=? AND created>?').get(uid,since).n>=10)throw new SearchError('回复太频繁，请稍后再试',429);
      return w.atomic(()=>{
       const q=db.prepare('SELECT uid FROM wall_questions WHERE id=?').get(id);
       if(!q)throw new SearchError('帖子不存在',404);
       if(replyTo!==null&&!db.prepare('SELECT 1 FROM wall_comments WHERE id=? AND question=?').get(replyTo,id))throw new SearchError('要回复的评论不存在',404);
       const created=new Date().toISOString();
       const row=db.prepare('INSERT INTO wall_comments(question,uid,text,created,reply_to) VALUES(?,?,?,?,?)').run(id,uid,text,created,replyTo);
       // Coins only for replying to somebody else's post, so nobody farms them on their own thread.
       const reward=String(q.uid)!==String(uid)&&meaningful(text)?w.grant(uid,'answer',fingerprint(text)):{amount:0,reason:'short',wallet:w.state(uid)};
       const [comment]=fetchComments(uid,id,Number(row.lastInsertRowid)-1,1);
       return {...comment,reward};
      });
    },
    deleteComment(uid,id){
      if(!uid)throw new SearchError('请先登录',401);
      if(!Number.isSafeInteger(id)||!db.prepare('DELETE FROM wall_comments WHERE id=? AND uid=?').run(id,uid).changes)throw new SearchError('找不到可删除的回复',404);
    },
    list(uid, before = Number.MAX_SAFE_INTEGER, circle = '') {
      if (!Number.isSafeInteger(before) || before < 1) throw new SearchError('分页参数无效',400);
      if (circle !== '' && !circleIds.has(circle)) throw new SearchError('没有这个圈子',400);
      const rows = db.prepare(`SELECT id,uid AS authorUid,title,text,tag,circle,created,uid=? AS mine,
          (SELECT COUNT(*) FROM wall_comments WHERE question=wall_questions.id) AS commentCount,
          (SELECT COUNT(*) FROM wall_likes WHERE question=wall_questions.id) AS likeCount,
          EXISTS(SELECT 1 FROM wall_likes WHERE question=wall_questions.id AND uid=?) AS liked
        FROM wall_questions WHERE id < ? AND (?='' OR circle=?) ORDER BY id DESC LIMIT 20`)
        .all(uid ?? 0, uid ?? 0, before, circle, circle);
      return rows.map(({authorUid,...row}) => ({...row,handle:handleFor(authorUid),answerCount:row.commentCount,mine:Boolean(row.mine),liked:Boolean(row.liked),preview:row.commentCount?fetchComments(uid,row.id,0,2):[]}));
    },
    publish(uid, input) {
      if (!uid) throw new SearchError('请先登录再发布问题',401);
      const text = typeof input?.text === 'string' ? input.text.trim() : '';
      const tag = input?.tag ?? '';
      const title = typeof input?.title === 'string' ? input.title.trim() : '';
      if (title.length > 60) throw new SearchError('标题最多 60 字',400);
      const circle = input?.circle ?? '';
      if (circle !== '' && !circleIds.has(circle)) throw new SearchError('请选择列表中的圈子',400);
      if (!text || text.length > 1000 || (tag !== '' && !tags.includes(tag))) throw new SearchError('帖子限 1–1000 字，请使用列表中的标签',400);
      // Anti-spam: at most 5 questions per account in any 10 minutes.
      const since = new Date(Date.now() - 10*60000).toISOString();
      if (db.prepare('SELECT COUNT(*) AS n FROM wall_questions WHERE uid=? AND created>?').get(uid,since).n >= 5)
        throw new SearchError('发布太频繁，请 10 分钟后再试',429);
      const created = new Date().toISOString();
      return w.atomic(()=>{
       const result=db.prepare('INSERT INTO wall_questions(uid,title,text,tag,circle,created) VALUES(?,?,?,?,?,?)').run(uid,title,text,tag,circle,created);
       const reward=meaningful(text)?w.grant(uid,'post',fingerprint(text)):{amount:0,reason:'short',wallet:w.state(uid)};
       return {id:Number(result.lastInsertRowid),title,text,tag,circle,created,mine:true,handle:handleFor(uid),commentCount:0,answerCount:0,preview:[],likeCount:0,liked:false,reward};
      });
    },
    withdraw(uid, id) {
      if (!uid) throw new SearchError('请先登录',401);
      return w.atomic(()=>{
       if (!Number.isSafeInteger(id) || !db.prepare('DELETE FROM wall_questions WHERE id=? AND uid=?').run(id,uid).changes)throw new SearchError('找不到可撤回的问题',404);
       db.prepare('DELETE FROM wall_comments WHERE question=?').run(id);
       db.prepare('DELETE FROM wall_answers WHERE question=?').run(id);
       db.prepare('DELETE FROM wall_likes WHERE question=?').run(id);
      });
    }
  };
}

const readHot = hotListReader();
const readFeed = zhihuFeedReader((...a) => require('./zhihu').search(...a));
let wall;
async function discover(req,res,url,json) {
  const route = url.pathname;
  if (req.method === 'GET' && route === '/api/discover/hot') return json(res,200,await readHot());
  if (req.method === 'GET' && route === '/api/discover/zhihu') return json(res,200,await readFeed(url.searchParams.get('circle') || ''));
  const {database,sessionUser} = require('./accounts');
  wall ??= questionWall(database());
  const uid = sessionUser(req)?.id;
  if (route === '/api/discover/circles' && req.method === 'GET') return json(res,200,{items:wall.circles()});
  if (route === '/api/discover/questions' && req.method === 'GET') {
    const before = url.searchParams.get('before');
    return json(res,200,{items:wall.list(uid,before === null ? undefined : Number(before),url.searchParams.get('circle') || '')});
  }
  if(req.method==='GET'&&route==='/api/discover/comments'){
    const after=url.searchParams.get('after');
    return json(res,200,{items:wall.comments(uid,Number(url.searchParams.get('id')),after===null?undefined:Number(after))});
  }
  if (req.method !== 'POST' || !['/api/discover/questions','/api/discover/withdraw','/api/discover/comments','/api/discover/comments/delete','/api/discover/like'].includes(route)) return json(res,404,{error:'未知操作'});
  if (!uid) return json(res,401,{error:'请先登录'});
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') return json(res,415,{error:'请使用 JSON 请求'});
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > 8192) return json(res,413,{error:'问题过长'});
    chunks.push(chunk);
  }
  const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (route.endsWith('/withdraw')) {
    wall.withdraw(uid,data?.id);
    return json(res,200,{ok:true});
  }
  if(route.endsWith('/like'))return json(res,200,wall.like(uid,data?.id));
  if(route.endsWith('/comments/delete')){wall.deleteComment(uid,data?.id);return json(res,200,{ok:true})}
  if(route.endsWith('/comments'))return json(res,201,wall.comment(uid,data));
  return json(res,201,wall.publish(uid,data));
}
module.exports = {discover,hotListReader,zhihuFeedReader,questionWall,CIRCLES};
