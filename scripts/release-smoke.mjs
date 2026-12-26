// Uses a fresh database on a local test mongod. Never reads the application MONGO_URL.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { app } from '../backend/index.js';
import Post from '../backend/models/postModel.js';
import User from '../backend/models/userModel.js';
import { issueSession } from '../backend/utils/session.js';
import { loadSite, ownerEmail } from '../backend/utils/site.js';
import { verifyRestore } from './restore-drill.mjs';
import { checkBrowser, withChrome } from './search-browser.mjs';

const port = Number(process.env.SMOKE_MONGO_PORT || 27017);
assert.ok(Number.isInteger(port) && port > 0 && port < 65536);
const db = 'scribeway_smoke_' + randomUUID().replaceAll('-','');
process.env.JWT_SECRET = randomUUID();
process.env.READERSHIP_ANALYTICS = 'true';
await mongoose.connect('mongodb://127.0.0.1:' + port + '/' + db, { serverSelectionTimeoutMS:5000 });
await loadSite();
const server = app.listen(0,'127.0.0.1');
await new Promise(resolve => server.once('listening',resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
try {
  const owner = await User.create({email:ownerEmail(),username:'fixture-editor',password:'unused'});
  let cookie;
  issueSession({cookie(name,value){ cookie=name+'='+value; return this; },json(){}},owner,true,true);
  const request = (path, method='GET', body, signed=false) => fetch(origin+path,{method,headers:{
    ...(signed ? {cookie} : {}), ...(body ? {'Content-Type':'application/json'} : {})
  },body:body ? JSON.stringify(body) : undefined});
  async function json(path, method, data, signed) {
    const response = await request(path,method,data,signed);
    if (!response.ok) throw Error(path+' '+response.status+' '+(await response.json()).message);
    return response.json();
  }
  assert.equal((await request('/healthz')).status,200);
  const privatePage = await request('/dashboard');
  assert.equal(privatePage.headers.get('x-robots-tag'),'noindex');
  assert.match(privatePage.headers.get('cache-control'),/no-store/);
  const draft = await json('/api/post/create','POST',{title:'Draft tutorial',category:'nodejs',content:'<p>Private text</p>',status:'draft'},true);
  const edit = '/api/post/updatepost/'+draft._id+'/'+owner.id;
  const detail = '/api/post/getposts?slug='+draft.slug;
  assert.equal((await json(detail)).posts.length,0);
  const published = await json(edit,'PUT',{ ...draft,status:'published',description:'A public summary',content:'<p>Published text</p>' },true);
  for(const [index,category] of Array.from({length:12}, (_,i)=>[i,i%2?'javascript':'reactjs'])) {
    await Post.create({title:'Guide '+index,slug:'guide-'+index,category,content:'<p>Section guide.</p>',userId:owner.id,status:'published'});
  }
  const cards = (await json('/api/post/cards?category=development&limit=30')).posts;
  assert.equal(cards.length,13);
  assert.ok(cards.every(card=>!('content' in card) && card.byline===owner.username));
  assert.equal((await json('/api/post/cards?category=nodejs')).posts.length,1);
  assert.deepEqual((await json('/api/post/sections')).sections,['development']);
  assert.match(await (await request('/feed.xml')).text(),/Draft tutorial/);
  const html = await (await request('/posts/'+draft.slug)).text();
  assert.match(html,/id="initial-article"/);
  const visit = randomUUID();
  for(const event of ['view','view','engaged','engaged','next']) {
    const target = cards.find(card=>card._id!==draft._id)._id;
    assert.equal((await request('/api/post/visit','POST',{event,visit,postId:draft._id,target})).status,204);
  }
  assert.equal((await request('/api/post/readership')).status,401);
  const [row] = (await json('/api/post/readership','GET',undefined,true)).rows;
  assert.deepEqual([row.views,row.reads,row.nextClicks],[1,1,1]);
  const creator = await User.create({username:'fixture-creator',email:'creator@example.test',password:'unused'});
  let creatorCookie;
  issueSession({cookie(name,value){creatorCookie=name+'='+value;return this;},json(){}},creator);
  const creatorRequest = (path,method='GET',data) => fetch(origin+path,{method,headers:{cookie:creatorCookie,'Content-Type':'application/json'},body:data && JSON.stringify(data)});
  assert.equal((await creatorRequest('/api/post/workspace')).status,403);
  const grant = '/api/user/creator/'+creator.id;
  assert.equal((await json(grant,'PUT',{approved:true},true)).direct,false);
  assert.equal((await json(grant,'PUT',{approved:true,direct:true},true)).direct,true);
  assert.deepEqual((await (await creatorRequest('/api/post/workspace')).json()).posts,[]);
  assert.equal((await creatorRequest('/api/post/updatepost/'+draft._id+'/'+creator.id,'PUT',published)).status,404);
  assert.equal((await creatorRequest('/api/post/deletepost/'+draft._id+'/'+creator.id,'DELETE')).status,404);
  assert.equal((await creatorRequest(grant,'PUT',{approved:false})).status,403);
  await checkBrowser(origin,{cookie:creatorCookie,ownerId:creator.id,ownerEmail:creator.email,slug:draft.slug});
  assert.deepEqual((await (await creatorRequest('/api/post/readership')).json()).rows.filter(row=>row._id===draft.id || row._id===draft._id),[]);
  const tagged = await (await creatorRequest('/api/post/create','POST',{title:'Winter journal',category:'Travel',tags:['Snow','snow'],content:'<p>Winter notes.</p>'})).json();
  assert.equal(tagged.status,"draft");
  assert.deepEqual(tagged.tags,['snow']);
  assert.deepEqual((await json('/api/post/cards?tag=snow')).posts,[]);
  const changed = await creatorRequest('/api/post/updatepost/'+tagged._id+'/'+creator.id,'PUT',{...tagged,status:'published'});
  assert.equal(changed.status,200);
  assert.deepEqual((await json('/api/post/cards?tag=snow')).posts.map(p=>p.title),['Winter journal']);
  assert.ok((await json('/api/post/sections')).sections.includes('travel'));
  const portfolio = await json('/api/post/cards?author='+creator.id);
  assert.deepEqual(portfolio.posts.map(p=>p.title).sort(),['Browser writing test','Winter journal']);
  assert.equal((await creatorRequest('/api/user/delete/'+creator.id,'DELETE')).status,409);
  await json(grant,'PUT',{approved:false},true);
  assert.equal((await creatorRequest('/api/post/workspace')).status,403);
  const hidden = await json(edit,'PUT',{ ...published,status:'draft',content:'<p>Work in progress</p>' },true);
  assert.equal((await request('/posts/'+draft.slug)).status,404);
  assert.ok(!(await (await request('/feed.xml')).text()).includes(draft.slug));
  const previous = (await json('/api/post/workspace?postId='+draft._id,'GET',undefined,true)).posts[0].previousRevision;
  assert.equal(previous.content,'<p>Published text</p>');
  await json(edit,'PUT',{ ...hidden,...previous,updatedAt:hidden.updatedAt,status:'published' },true);
  const article = (await json(detail)).posts[0];
  assert.equal(article.content,previous.content);
  assert.equal(article.previousRevision,undefined);

  await User.create({username:'fixture-commenter',email:'commenter@example.test',password:'unused'});
  const commenter = await User.findOne({username:'fixture-commenter'});
  let readerCookie;
  issueSession({cookie(name,value){readerCookie=name+'='+value;return this;},json(){}},commenter);
  const comment = await fetch(origin+'/api/comment/create',{method:'POST',headers:{cookie:readerCookie,'Content-Type':'application/json'},
    body:JSON.stringify({userId:commenter.id,postId:draft._id,content:'Fixture correction'})});
  assert.equal(comment.status,200);
  const commentId = (await comment.json())._id;
  assert.equal((await request('/api/comment/deletecomment/'+commentId,'DELETE',undefined,true)).status,200);

  assert.equal((await request('/api/user/activity')).status,401);
  assert.equal((await creatorRequest('/api/user/activity')).status,403);
  const activity = kind => json('/api/user/activity?kind='+kind,'GET',undefined,true);
  const access = await activity('creator');
  assert.deepEqual(access.events.map(event=>event.action),['revoked','trusted','granted']);
  assert.ok(access.events.every(event=>event.targetName===creator.username && event.actorName===owner.username));
  const moderation = await activity('comment');
  assert.equal(moderation.events[0].target,commentId);
  assert.equal(moderation.events[0].action,'deleted');
  assert.ok(!JSON.stringify(moderation).includes('Fixture correction'));
  const publishing = await activity('article');
  assert.ok(publishing.events.some(event=>event.target===draft._id && event.action==='published'));
  assert.ok(!JSON.stringify(publishing).includes('Work in progress'));
  assert.equal((await request('/api/user/activity?kind=unknown','GET',undefined,true)).status,400);
  await withChrome(async ({call,evaluate,waitFor})=>{
    await call('Network.setCookie',{name:'access_token',value:cookie.split('=')[1],url:origin,httpOnly:true});
    await call('Page.navigate',{url:origin+'/about'});
    await waitFor("!!document.querySelector('.publication-mast')");
    const currentUser = {_id:owner.id,isAdmin:true,username:owner.username};
    const persisted = JSON.stringify({user:JSON.stringify({currentUser}),_persist:JSON.stringify({version:2,rehydrated:true})});
    await evaluate('localStorage.setItem("persist:root",'+JSON.stringify(persisted)+')');
    await call('Page.navigate',{url:origin+'/dashboard?tab=activity'});
    await waitFor("!!document.querySelector('.workspace tbody a')");
    await evaluate("[...document.querySelectorAll('.workspace .filter-chip')].find(chip=>chip.textContent==='Creator access').click()");
    await waitFor("document.querySelectorAll('.workspace tbody tr').length===3 && document.querySelector('tbody').textContent.includes('Granted access')");
    await evaluate("[...document.querySelectorAll('.workspace .filter-chip')].find(chip=>chip.textContent==='Moderation').click()");
    await waitFor("document.querySelector('tbody')?.textContent.includes('Deleted comment')");
  });
  console.log('Passed owner-only activity history, current record lookup and browser filters.');

  const token = randomUUID().replaceAll('-','').repeat(2);
  await User.create({ username:'fixture-reader',email:'reader@example.test',password:'unused',resetDigest:createHash('sha256').update(token).digest('hex'),resetExpires:new Date(Date.now()+60000) });
  const reset = {token,password:'fixture-password'};
  assert.equal((await request('/api/auth/reset-password','POST',reset)).status,200);
  assert.equal((await request('/api/auth/reset-password','POST',reset)).status,400);
  assert.equal((await request('/api/auth/signin','POST',{email:'reader@example.test',password:reset.password})).status,200);
  if (process.env.SMOKE_RESTORE === 'true') await verifyRestore(mongoose.connection);
  console.log('Passed section filtering, cards, RSS, private drafts, publication, revision restore, reset tokens and deduplicated readership.');
} finally {
  await new Promise(resolve=>server.close(resolve));
  // Only this run's randomly named loopback database can be removed.
  assert.equal(mongoose.connection.name,db);
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
