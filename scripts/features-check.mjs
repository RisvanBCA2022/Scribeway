// Integration checks on an explicit isolated loopback port. Never uses MONGO_URL.
// With --cleanup, drop only this invocation's freshly generated smoke database.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import bcryptjs from 'bcryptjs';
import mongoose from 'mongoose';
import { app } from '../backend/index.js';
import User from '../backend/models/userModel.js';
import Comment from '../backend/models/commentModel.js';
import Post from '../backend/models/postModel.js';
import { issueSession } from '../backend/utils/session.js';
import { featuredPage, releasePage } from '../backend/controllers/discovery.js';
import { publishedArticles } from '../backend/utils/publication.js';
import { loadSite, ownerEmail, Site } from '../backend/utils/site.js';
import { signature } from '../backend/utils/imageStorage.js';
import { createServer } from 'node:http';
import { withChrome } from './search-browser.mjs';

const port = Number(process.argv[2]);
assert.ok(Number.isInteger(port) && port > 0 && port < 65536, 'Pass an isolated local MongoDB port');
process.env.JWT_SECRET = randomUUID();
const db = 'scribeway_smoke_features_' + randomUUID().replaceAll('-','');
await mongoose.connect('mongodb://127.0.0.1:' + port + '/' + db, {serverSelectionTimeoutMS:4000});
// Each account gets its own address, so together they stay within the per-visitor request limits.
app.set('trust proxy',1);
const server = app.listen(0,'127.0.0.1');
await new Promise(resolve=>server.once('listening',resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
async function account(username, creatorApproved) {
  const user = await User.create({username,creatorApproved,email:username+'@example.test',password:'unused'});
  let cookie;
  issueSession({cookie(name,value){cookie=name+'='+value;return this;},json(){}},user);
  return {user,cookie};
}
async function request(path, actor, method='GET', body, status=200) {
  const response = await fetch(origin+path,{method,headers:{
    ...(actor && {cookie:actor.cookie,'X-Forwarded-For':'2001:db8::'+actor.user.id.slice(-4)}), 'Content-Type':'application/json'
  },body:body && JSON.stringify(body)});
  assert.equal(response.status,status,method+' '+path+' returned '+response.status);
  return response.headers.get('content-type')?.includes('application/json') ? response.json() : response.text();
}
try {
  await Promise.all([Post.init(),User.init(),Comment.init()]);
  const author = await account('test-writer',true);
  const reader = await account('test-reader',false);
  const other = await account('test-other',true);
  let story = await request('/api/post/create',author,'POST',{
    title:'The long road',customSlug:'road',seoTitle:'Travel & time',seoDescription:'Autumn travel',
    content:'<p>First release.</p>'.repeat(90),category:'travel',status:'scheduled',publishedAt:new Date(Date.now()+60000).toISOString()
  },201);
  const edit = '/api/post/updatepost/'+story._id+'/';
  const bookmark = '/api/user/reading-list/'+story._id;
  const list = '/api/user/reading-list';
  const table = '/api/post/workspace?view=table&visibility=';
  const detail = '/api/post/getposts?slug=road';
  async function visibility(live) {
    const sections = await request('/api/post/sections');
    assert.equal(sections.sections.includes('travel'),live);
    const html = await request('/posts/road',null,'GET',null,live?200:404);
    assert.equal(html.includes('Travel &amp; time'),live);
    for (const path of ['/feed.xml','/sitemap.xml']) assert.equal((await request(path)).includes('/posts/road'),live);
    for (const path of [detail,'/api/post/cards?category=travel']) assert.equal((await request(path)).posts.length,Number(live));
    await request('/api/comment/getpostcomments/'+story._id,null,'GET',null,live?200:404);
    const topic = await request('/topics/travel',null,'GET',null,live?200:404);
    assert.equal(topic.includes('/posts/road'),live);
    assert.equal((await request('/sitemap.xml')).includes('/topics/travel'),live);
  }
  await visibility(false);
  await request(bookmark,reader,'PUT',null,404);
  await request(edit+other.user.id,other,'PUT',{...story,status:'published'},404);
  assert.equal((await request(table+'scheduled',other)).posts.length,0);
  assert.equal((await request(table+'scheduled',author)).posts[0].content,undefined);
  const release = new Date(Date.now()+1500);
  story = await request(edit+author.user.id,author,'PUT',{...story,publishedAt:release.toISOString()});
  await delay(Math.max(0,release-Date.now()+100));
  await visibility(true);
  assert.equal((await request(table+'published',author)).posts[0].status,'published');
  await request(bookmark,reader,'PUT');
  await request(bookmark,reader,'PUT');
  assert.equal((await request(list,reader)).posts.length,1);
  assert.equal((await request(list,other)).posts.length,0);
  const update = (post,fields,status)=>request(edit+author.user.id,author,'PUT',{...post,...fields},status);
  let current = await update(story,{status:'published',content:'<p>Second release</p>'});
  await update(story,{status:'draft'},409);
  current = await update(current,{status:'archived'});
  assert.equal(current.previousRevision.content,'<p>Second release</p>');
  assert.equal(current.olderRevisions[0].content,story.content);
  await visibility(false);
  assert.deepEqual((await request(list,reader)).posts,[{_id:story._id}]);
  await request(bookmark,reader,'DELETE');
  current = await update(current,{status:'scheduled',publishedAt:new Date(Date.now()+60000).toISOString()});
  current = await update(current,{status:'draft'});
  assert.equal(current.publishedAt,null);
  await update(current,{status:'published',content:story.content});
  const restored = (await request(detail)).posts[0];
  assert.equal(restored.content,story.content);
  assert.ok(!('olderRevisions' in restored || 'previousRevision' in restored));
  console.log('Passed deadline, public surfaces, ownership, archive, cancellation, history and bookmark privacy.');
  const privateChanges = {intent:'saveWorkingCopy',title:'Unreleased headline',content:'<p>Hidden notes</p>',featured:true};
  const saved = await update(restored,privateChanges);
  assert.equal(saved.workingCopy.featured,undefined);
  assert.equal(saved.updatedAt,restored.updatedAt);
  assert.equal((await request(detail)).posts[0].workingCopy,undefined);
  assert.ok(!(await request('/posts/road')).includes('Hidden notes'));
  assert.equal((await request('/api/post/cards?searchTerm=Hidden')).posts.length,0);
  assert.deepEqual(Object.keys((await request(table+'published',author)).posts[0].workingCopy),['savedAt']);
  const workspace = '/api/post/workspace?postId='+story._id;
  assert.equal((await request(workspace,other)).posts.length,0);
  assert.equal((await request(workspace,author)).posts[0].workingCopy.title,privateChanges.title);
  await update(restored,privateChanges,409);
  await update(restored,{status:'published'},409);
  const workingVersion = saved.workingCopy._id;
  const revised = await update(restored,{...privateChanges,workingVersion});
  assert.notEqual(revised.workingCopy._id,workingVersion);
  await update(restored,{intent:'discardWorkingCopy',workingVersion},409);
  const clean = await update(restored,{intent:'discardWorkingCopy',workingVersion:revised.workingCopy._id});
  assert.equal(clean.workingCopy,undefined);
  assert.equal(clean.updatedAt,restored.updatedAt);
  console.log('Passed private editing, version conflicts, discard and public date stability.');
  const profile = '/api/user/update/'+author.user.id;
  await request(profile,other,'PUT',{bio:'Wrong account'},403);
  await request(profile,author,'PUT',{bio:'x'.repeat(301)},400);
  await request(profile,author,'PUT',{password:''},400);
  await request(profile,author,'PUT',{bio:'  Field notes from the road.  '});
  const portfolio = await request('/api/post/cards?author='+author.user.id);
  assert.equal(portfolio.author.bio,'Field notes from the road.');
  assert.deepEqual(Object.keys(portfolio.author).sort(),['_id','bio','profilePicture','username']);
  assert.equal((await request('/api/post/cards?author='+other.user.id)).author,undefined);
  const time = new Date();
  await Comment.insertMany(Array.from({length:19},(_,index)=>({
    content:'Reply '+index,userId:reader.user.id,postId:story._id,createdAt:time
  })));
  const thread = '/api/comment/getpostcomments/'+story._id;
  await request(thread+'?limit=900',null,'GET',null,400);
  await request(thread+'?limit=15&before=invalid',null,'GET',null,400);
  const first = await request(thread+'?limit=15');
  assert.equal(first.comments.length,15);
  assert.equal(first.comments[0].author.username,reader.user.username);
  assert.equal(first.comments[0].author.email,undefined);
  const react = '/api/comment/likecomment/'+first.comments[0]._id;
  await request(react,reader,'PUT',{liked:'false'},400);
  await Promise.all([reader,reader,author,author,other].map(actor=>request(react,actor,'PUT',{liked:true})));
  const liked = await request(react,reader,'PUT',{liked:true});
  assert.equal(liked.numberOfLikes,3);
  assert.equal(new Set(liked.likes).size,3);
  await Promise.all([author,other].map(actor=>request(react,actor,'PUT',{liked:false})));
  const toggled = await request(react,reader,'PUT');
  assert.equal(toggled.numberOfLikes,0);
  assert.deepEqual(toggled.likes,[]);
  console.log('Passed concurrent reactions, idempotent retries and legacy toggles.');
  await request('/api/comment/create',reader,'POST',{userId:reader.user.id,postId:story._id,content:'New arrival'});
  const last = await request(thread+'?limit=15&before='+first.next);
  assert.equal(last.next,null);
  assert.equal(new Set([...first.comments,...last.comments].map(row=>row._id)).size,19);
  assert.equal((await request(thread)).length,20);
  console.log('Passed profile boundaries, equal timestamp pagination, concurrent insert and legacy thread.');
  // Replies share a thread, page in order and leave a marker when the first comment goes.
  const say = (actor,content,replyingTo,status) => request('/api/comment/create',actor,'POST',{userId:actor.user.id,postId:story._id,content,replyingTo},status);
  const opening = await say(reader,'Opening\nquestion');
  const answers = [];
  for (let index=0;index<5;index++) answers.push(await say(author,'Answer '+index,index ? answers[0]._id : opening._id));
  assert.ok(answers.every(answer=>answer.parentId===opening._id));
  await say(reader,'x'.repeat(2001),undefined,400);
  const top = await request(thread+'?limit=1');
  assert.equal(top.total,26);
  assert.deepEqual([top.comments[0].replyCount,top.comments[0].replies.length,top.comments[0].replies[1].replyToName],[5,3,'test-writer']);
  const rest = await request('/api/comment/replies/'+opening._id+'?after='+top.comments[0].nextReply);
  assert.deepEqual([...top.comments[0].replies,...rest.replies].map(row=>row._id),answers.map(row=>row._id));
  assert.equal(rest.nextReply,null);
  await request('/api/comment/deletecomment/'+opening._id,other,'DELETE',undefined,403);
  await request('/api/comment/deletecomment/'+opening._id,reader,'DELETE');
  const marker = (await request(thread+'?limit=1')).comments[0];
  assert.deepEqual([marker.deleted,marker.content,marker.author,marker.replyCount],[true,'',null,5]);
  await say(reader,'Too late',opening._id,404);
  await Promise.all(answers.map(answer=>request('/api/comment/deletecomment/'+answer._id,author,'DELETE')));
  assert.equal(await Comment.countDocuments({postId:story._id}),20);
  // Listing pages.
  const profilePage = await request('/authors/test-writer');
  assert.ok(profilePage.includes('Field notes from the road.') && !profilePage.includes('@example.test'));
  await request('/authors/test-reader',null,'GET',null,404);
  await request('/topics/unknown',null,'GET',null,404);
  console.log('Passed threaded replies, removal markers and server-rendered listing pages.');
  // Site settings: owner only, stored, applied at once and never revealing the owner.
  await loadSite();
  assert.equal((await Site.findById('main').lean()).ownerEmail,ownerEmail());
  const ownerUser = await User.create({username:'test-owner',email:ownerEmail(),password:'unused'});
  const signIn = verified => { let cookie; issueSession({cookie(name,value){cookie=name+'='+value;return this;},json(){}},ownerUser,verified,verified); return {user:ownerUser,cookie}; };
  const boss = signIn(true);
  const site = await request('/api/site');
  assert.ok(!JSON.stringify(site).includes(ownerEmail()));
  const renamed = {...site,name:'Tide & <Co>',contactEmail:'desk@example.test',ownerEmail:author.user.email};
  await request('/api/site',null,'PUT',renamed,401);
  for (const actor of [reader,author,signIn(false)]) await request('/api/site',actor,'PUT',renamed,403);
  await request('/api/site',boss,'PUT',{...renamed,privacyUrl:'javascript:alert(1)'},400);
  await request('/api/site',boss,'PUT',renamed);
  assert.equal((await Site.findById('main').lean()).ownerEmail,ownerEmail());
  assert.equal((await request('/api/user/me',boss)).isAdmin,true);
  assert.equal((await request('/api/user/me',author)).isAdmin,false);
  for (const path of ['/','/about','/posts/road']) {
    const html = await request(path);
    assert.ok(html.includes('Tide &amp; &lt;Co&gt;</title>') && !html.includes('<Co>') && !html.includes(ownerEmail()),path);
  }
  assert.ok((await request('/feed.xml')).includes('<title>Tide &amp; &lt;Co&gt;</title>'));
  await loadSite();
  assert.equal((await request('/api/site')).name,'Tide & <Co>');
  await request('/api/site',boss,'PUT',site);
  console.log('Passed owner-only site settings, safe rendering and protected owner identity.');
  // Review before publishing: a new writer submits, the owner approves or sends back.
  const newcomer = await account('test-newcomer',false);
  const access = '/api/user/creator/'+newcomer.user.id;
  assert.equal((await request('/api/user/me',author)).canPublish,true);
  await request(access,author,'PUT',{approved:true,direct:true},403);
  await request(access,boss,'PUT',{approved:true,direct:'yes'},400);
  assert.deepEqual(await request(access,boss,'PUT',{approved:true}),{approved:true,direct:false});
  assert.equal((await request('/api/user/me',newcomer)).canPublish,false);
  await request('/api/post/create',newcomer,'POST',{title:'Blocked',content:'<p>x</p>',status:'published'},403);
  const queue = '/api/post/workspace?view=table&visibility=pending';
  const change = (actor,post,fields,status)=>request('/api/post/updatepost/'+post._id+'/'+actor.user.id,actor,'PUT',{...post,...fields},status);
  let entry = await request('/api/post/create',newcomer,'POST',{title:'First light',customSlug:'first-light',content:'<p>Dawn text</p>',status:'pending'},201);
  await request('/posts/first-light',null,'GET',null,404);
  assert.ok(!(await request('/sitemap.xml')).includes('first-light'));
  assert.deepEqual((await request(queue,boss)).posts.map(row=>[row.title,row.author]),[['First light','test-newcomer']]);
  assert.deepEqual((await request(queue,other)).posts,[]);
  await change(newcomer,entry,{intent:'sendBack',note:'Mine'},403);
  const stale = entry;
  entry = await change(newcomer,entry,{status:'pending',content:'<p>Dawn text two</p>'});
  await change(boss,stale,{status:'published'},409);
  entry = await change(boss,entry,{intent:'sendBack',note:'Add a source'});
  assert.deepEqual([entry.status,entry.reviewNote],['draft','Add a source']);
  assert.equal((await request('/api/post/workspace?view=table',newcomer)).posts[0].returned,true);
  assert.equal((await request('/api/post/workspace?postId='+entry._id,newcomer)).posts[0].reviewNote,'Add a source');
  assert.deepEqual((await request(queue,boss)).posts,[]);
  entry = await change(newcomer,entry,{status:'pending'});
  entry = await change(boss,entry,{status:'published'});
  assert.equal(entry.userId,newcomer.user.id);
  for (const path of ['/posts/first-light','/api/post/getposts?slug=first-light']) assert.ok(!JSON.stringify(await request(path)).includes('reviewNote'));
  await change(newcomer,entry,{status:undefined,content:'<p>Sneaky</p>'},403);
  let edited = await change(newcomer,entry,{intent:'submitWorkingCopy',content:'<p>Better dawn</p>'});
  assert.ok(!(await request('/posts/first-light')).includes('Better dawn'));
  assert.equal((await request(queue,boss)).posts.length,1);
  edited = await change(boss,entry,{intent:'sendBack',note:'Shorter please',workingVersion:edited.workingCopy._id});
  assert.equal(edited.workingCopy.submittedAt,undefined);
  assert.equal(edited.workingCopy.content,'<p>Better dawn</p>');
  assert.ok((await request('/posts/first-light')).includes('Dawn text two'));
  edited = await change(newcomer,entry,{intent:'submitWorkingCopy',content:'<p>Better dawn</p>',workingVersion:edited.workingCopy._id});
  await change(boss,entry,{content:'<p>Better dawn</p>',status:'published',workingVersion:edited.workingCopy._id});
  assert.ok((await request('/posts/first-light')).includes('Better dawn'));
  assert.deepEqual((await request(queue,boss)).posts,[]);
  assert.equal((await request(access,boss,'PUT',{approved:true,direct:true})).direct,true);
  assert.equal((await request(access,boss,'PUT',{approved:true})).direct,true);
  const quick = await request('/api/post/create',newcomer,'POST',{title:'Trusted now',content:'<p>x</p>',status:'published'},201);
  // Losing direct publishing stops upcoming posts, but not one whose time has passed.
  const upcoming = await request('/api/post/create',newcomer,'POST',{title:'Not yet',content:'<p>x</p>',status:'scheduled',publishedAt:new Date(Date.now()+3600000).toISOString()},201);
  await Post.updateOne({_id:quick._id},{$set:{status:'scheduled',publishedAt:new Date(Date.now()-1000)}});
  const held = async () => { const post = await Post.findById(upcoming._id).lean(); return [post.status,post.publishedAt]; };
  await request(access,boss,'PUT',{approved:true,direct:false});
  assert.deepEqual(await held(),['pending',null]);
  await request(access,boss,'PUT',{approved:true,direct:true});
  await Post.updateOne({_id:upcoming._id},{$set:{status:'scheduled',publishedAt:new Date(Date.now()+3600000)}});
  await request(access,boss,'PUT',{approved:false});
  assert.deepEqual(await held(),['draft',null]);
  await request('/posts/'+quick.slug);
  await request('/api/post/workspace',newcomer,'GET',null,403);
  assert.equal((await request(access,boss,'PUT',{approved:true})).direct,false);
  const logged = (await request('/api/user/activity',boss)).events.map(event=>event.action);
  for (const action of ['submitted','returned','published','granted','revoked','trusted']) assert.ok(logged.includes(action),action);
  for (const post of [entry,quick,upcoming]) await request('/api/post/deletepost/'+post._id+'/'+boss.user.id,boss,'DELETE');
  console.log('Passed submissions, notes, approval, live edits, stale versions and direct publishing access.');
  // Requests to write, and the scoring page that exists only once written.
  const hopeful = await account('test-hopeful',false);
  const guest = await account('test-guest',false);
  const ask = '/api/user/write-request', asked = '/api/user/write-requests';
  await request(ask,null,'POST',{message:'Hi'},401);
  await request(ask,author,'POST',{message:'Hi'},409);
  await request(ask,hopeful,'POST',{message:' '},400);
  assert.equal((await request(ask,hopeful,'POST',{message:'<b>Trains</b>'},201)).writeRequest.state,'waiting');
  await request(ask,hopeful,'DELETE');
  await request(ask,hopeful,'DELETE',undefined,409);
  await request(ask,hopeful,'POST',{message:'<b>Trains</b>'},201);
  await request(asked,null,'GET',null,401);
  for (const actor of [hopeful,author]) await request(asked,actor,'GET',null,403);
  await request(asked+'/'+hopeful.user.id+'/decline',hopeful,'POST',undefined,403);
  assert.deepEqual((await request(asked,boss)).requests.map(row=>[row.username,row.message]),[['test-hopeful','<b>Trains</b>']]);
  assert.ok(!JSON.stringify(await request('/api/user/'+hopeful.user.id)).includes('Trains'));
  await request(asked+'/'+hopeful.user.id+'/decline',boss,'POST');
  assert.equal((await request('/api/user/me',hopeful)).writeRequest.state,'declined');
  await request(ask,hopeful,'DELETE',undefined,409);
  await request(ask,hopeful,'POST',{message:'Again'},409);
  await User.updateOne({_id:hopeful.user.id},{$set:{'writeRequest.declinedAt':new Date(Date.now()-31*86400000)}});
  await request(ask,hopeful,'POST',{message:'Again'},201);
  await request('/api/user/creator/'+hopeful.user.id,boss,'PUT',{approved:true});
  assert.equal((await request(asked,boss)).total,0);
  const welcomed = await request('/api/user/me',hopeful);
  assert.deepEqual([welcomed.role,welcomed.canPublish,welcomed.writeRequest],['creator',false,undefined]);
  await request('/how-we-score',null,'GET',null,404);
  assert.ok(!(await request('/sitemap.xml')).includes('how-we-score'));
  await request('/api/site',boss,'PUT',{...site,scoring:'Ten is rare.\n\n<script>alert(1)</script> is not a score.'});
  const method = await request('/how-we-score');
  assert.ok(method.includes('<title>How we score | ') && method.includes('Ten is rare.') && !method.includes('<script>alert(1)'));
  assert.ok((await request('/sitemap.xml')).includes('how-we-score'));
  await request('/api/site',boss,'PUT',site);
  await request('/how-we-score',null,'GET',null,404);
  console.log('Passed write requests, the pause after a decline, and the owner-written scoring page.');
  // Page details for search engines, policies, comment reports, interests and subject pages.
  {
    const front = await request('/');
    for (const part of ['"@type":"WebSite"','og:image','og:site_name','/favicon.svg']) assert.ok(front.includes(part),part);
    assert.ok((await request('/about')).match(/<title>About \|.*<h1>About /s));
    for (const [path,hidden] of [['/search?searchTerm=x',true],['/settings',true],['/about',false],['/',false]])
      assert.equal((await fetch(origin+path)).headers.has('x-robots-tag'),hidden,path);
    for (const file of ['favicon.svg','icon-192.png','share.png']) assert.equal((await fetch(origin+'/'+file)).status,200);
    await request('/privacy',null,'GET',null,404);
    const words = {privacy:'We keep very little.\n\n## <b>Contact</b>\nWrite to us.',terms:''};
    await request('/api/site/policies',author,'PUT',words,403);
    await request('/api/site/policies',boss,'PUT',{...words,terms:'Law of [YOUR COUNTRY]'},400);
    assert.equal((await request('/api/site/policies',boss,'PUT',words)).privacyPage,true);
    const policy = await request('/privacy');
    assert.ok(policy.includes('<h2>&lt;b&gt;Contact&lt;/b&gt;</h2>') && policy.includes('<title>Privacy policy |'));
    assert.ok(!(await request('/')).includes('We keep very little.') && (await request('/sitemap.xml')).includes('/privacy<'));
    await request('/api/site',boss,'PUT',site);
    assert.equal((await request('/api/site')).privacyPage,true);
    const make = (title,more)=>request('/api/post/create',author,'POST',{title,content:'<p>Text</p>',status:'published',...more},201);
    const review = await make('Tide review',{subject:'Hollow Tide: Remake',category:'sailing',format:'review',review:{kind:'game',score:7.5,verdict:'Good'}});
    const secret = await request('/api/post/create',author,'POST',{title:'Tide secret',content:'<p>Text</p>',subject:'Hollow Tide Remake',status:'draft'},201);
    const lone = await fetch(origin+'/subjects/hollow-tide-remake');
    assert.deepEqual([lone.status,lone.headers.get('x-robots-tag')],[200,'noindex, follow']);
    assert.ok(!(await request('/sitemap.xml')).includes('/subjects/'));
    const guide = await make('Tide guide',{subject:'hollow tide remake',category:'cooking',format:'guide'});
    const subjectPage = await fetch(origin+'/subjects/hollow-tide-remake');
    assert.equal(subjectPage.headers.has('x-robots-tag'),false);
    const subjectHtml = await subjectPage.text();
    assert.ok(subjectHtml.includes('our score is 7.5 out of 10') && subjectHtml.includes('"VideoGame"') && !subjectHtml.includes('Tide secret'));
    assert.ok((await request('/sitemap.xml')).includes('/subjects/hollow-tide-remake<'));
    await request('/subjects/nothing-here',null,'GET',null,404);
    const matches = async query=>(await request('/api/post/cards?'+query)).posts.map(post=>post.title);
    assert.deepEqual(await matches('topics=sailing&formats=guide'),['Tide guide','Tide review']);
    assert.deepEqual(await matches('topics=cooking'),['Tide guide']);
    await request('/api/user/interests',null,'GET',null,401);
    await request('/api/user/interests',reader,'PUT',{topics:['cooking'],formats:[]});
    assert.deepEqual((await request('/api/user/interests',reader)).interests,{topics:['cooking'],formats:[]});
    assert.equal((await request('/api/user/interests',other)).interests,null);
    const note = await request('/api/comment/create',other,'POST',{userId:other.user.id,postId:review._id,content:'Buy lamps'});
    const flag = (actor,body,status)=>request('/api/comment/report/'+note._id,actor,'POST',body,status);
    await flag(null,{reason:'spam'},401);
    await flag(other,{reason:'spam'},400);
    await flag(reader,{reason:'spam',details:'Advert'},201);
    await flag(reader,{reason:'abuse'},201);
    await flag(author,{reason:'other'},201);
    await request('/api/comment/reports',author,'GET',null,403);
    let waiting = await request('/api/comment/reports',boss);
    assert.deepEqual([waiting.total,waiting.reports[0].count,waiting.reports[0].content,waiting.reports[0].reasons[0]],[1,2,'Buy lamps',{reason:'abuse',details:'',by:'test-reader'}]);
    const told = async ()=>(await request('/api/user/notifications',boss)).items.filter(item=>item.kind==='report').length;
    assert.equal(await told(),1);
    await request('/api/comment/reports/'+note._id+'/dismiss',boss,'POST');
    assert.deepEqual([(await request('/api/comment/reports',boss)).total,await told()],[0,0]);
    await flag(reader,{reason:'spam'},201);
    await request('/api/comment/deletecomment/'+note._id,boss,'DELETE');
    assert.deepEqual([(await request('/api/comment/reports',boss)).total,await told()],[0,0]);
    for (const post of [review,guide,secret]) await request('/api/post/deletepost/'+post._id+'/'+boss.user.id,boss,'DELETE');
    await request('/api/user/interests',reader,'PUT',{topics:[],formats:[]});
    console.log('Passed search details, policies, subject pages, interests and private comment reports.');
  }
  // Notifications created by the review, request and comment steps.
  {
  const box = '/api/user/notifications';
  const kinds = async actor=>(await request(box,actor)).items.map(item=>item.kind);
  await request(box,null,'GET',null,401);
  await request(box+'/count',null,'GET',null,401);
  const nightly = await account('test-nightly',false);
  await request(ask,nightly,'POST',{message:'Hello'},201);
  assert.equal((await request(box,boss)).items[0].actorName,'test-nightly');
  await request(ask,nightly,'DELETE');
  assert.ok(!(await kinds(boss)).includes('request'));
  await request(ask,nightly,'POST',{message:'Hello'},201);
  await request('/api/user/creator/'+nightly.user.id,boss,'PUT',{approved:true});
  assert.ok(!(await kinds(boss)).includes('request'));
  assert.deepEqual(await kinds(nightly),['accepted']);
  let bell = await request('/api/post/create',nightly,'POST',{title:'Bell story',customSlug:'bell-story',content:'<p>x</p>',status:'pending'},201);
  assert.deepEqual((await request(box,boss)).items.map(item=>[item.kind,item.title]),[['waiting','Bell story']]);
  bell = await change(boss,bell,{intent:'sendBack',note:'More please'});
  assert.deepEqual([await kinds(boss),await kinds(nightly)],[[],['returned','accepted']]);
  bell = await change(nightly,bell,{status:'pending'});
  bell = await change(boss,bell,{status:'published'});
  assert.deepEqual([await kinds(boss),await kinds(nightly)],[[],['approved','returned','accepted']]);
  let bellEdit = await change(nightly,bell,{intent:'submitWorkingCopy',content:'<p>y</p>'});
  bellEdit = await change(nightly,bell,{intent:'submitWorkingCopy',content:'<p>z</p>',workingVersion:bellEdit.workingCopy._id});
  assert.deepEqual(await kinds(boss),['waiting']);
  await change(nightly,bell,{intent:'discardWorkingCopy',workingVersion:bellEdit.workingCopy._id});
  assert.deepEqual(await kinds(boss),[]);
  const remark = (actor,content,replyingTo)=>request('/api/comment/create',actor,'POST',{userId:actor.user.id,postId:bell._id,content,replyingTo});
  const opening = await remark(reader,'First');
  await remark(reader,'Me again',opening._id);
  assert.deepEqual(await kinds(reader),[]);
  const answer = await remark(nightly,'Thanks',opening._id);
  await remark(other,'Agreed',opening._id);
  assert.equal((await request(box+'/count',reader)).unread,2);
  assert.equal((await request(box+'/count',other)).unread,0);
  await request('/api/comment/deletecomment/'+answer._id,nightly,'DELETE');
  const inbox = (await request(box,reader)).items;
  assert.deepEqual(inbox.map(item=>[item.kind,item.actorName,item.slug]),[['reply','test-other','bell-story']]);
  await request(box+'/read',other,'POST',{until:new Date().toISOString()});
  assert.equal((await request(box+'/count',reader)).unread,1);
  await request(box+'/read',reader,'POST',{until:inbox[0].time});
  assert.equal((await request(box+'/count',reader)).unread,0);
  bell = (await request('/api/post/workspace?postId='+bell._id,nightly)).posts[0];
  await change(nightly,bell,{status:'draft'});
  assert.ok(!JSON.stringify(await request(box,reader)).includes('Bell story'));
  await request('/api/post/deletepost/'+bell._id+'/'+boss.user.id,boss,'DELETE');
  assert.deepEqual([await kinds(reader),await kinds(nightly)],[[],['accepted']]);
  await request('/api/user/delete/'+nightly.user.id,boss,'DELETE');
  console.log('Passed notifications for reviews, requests and replies, with privacy and cleanup.');
  }
  // Reviews, spoilers and checklist progress against real database updates.
  const guide = await request('/api/post/create',author,'POST',{title:'Harbour lanterns',customSlug:'lanterns',status:'published',
    format:'review',subject:'Hollow Tide',review:{kind:'game',score:8.5,good:['Tides']},
    content:'<p class="box-spoiler">Hidden ending</p><p>Open text</p><h2>Harbour</h2><ul><li data-list="unchecked">Steps</li><li data-list="unchecked">Roof</li></ul>'},201);
  const page = await request('/posts/lanterns');
  assert.match(page,/"ratingValue":8.5/);
  assert.ok(!page.slice(0,page.indexOf('</head>')).includes('Hidden ending'));
  const card = (await request('/api/post/cards?subject=hollow%20tide')).posts[0];
  assert.deepEqual([card.score,card.excerpt],[8.5,'Open text']);
  const ticks = '/api/user/progress/'+guide._id;
  await request(ticks,null,'PUT',{add:['a1'],total:3},401);
  await request(ticks,reader,'PUT',{add:['$done'],total:3},400);
  await Promise.all(['a1','b2','c3'].map(item=>request(ticks,reader,'PUT',{add:[item],total:3})));
  await request(ticks,reader,'PUT',{remove:['b2'],total:3});
  assert.deepEqual((await request(ticks,reader)).done.sort(),['a1','c3']);
  assert.deepEqual((await request(ticks,other)).done,[]);
  assert.deepEqual((await request('/api/user/progress',reader)).guides.map(row=>[row.slug,row.done,row.total]),[['lanterns',2,3]]);
  await request('/api/post/updatepost/'+guide._id+'/'+author.user.id,author,'PUT',{...guide,status:'archived'});
  assert.deepEqual((await request('/api/user/progress',reader)).guides,[]);
  await request(ticks,reader,'PUT',{add:['b2'],total:3},404);
  await request('/api/post/deletepost/'+guide._id+'/'+author.user.id,author,'DELETE');
  assert.deepEqual((await request(ticks,reader)).done,[]);
  console.log('Passed review markup, spoiler-free excerpts, concurrent ticks and progress privacy.');
  const outsider = await account('outsider',true), visitor = await account('visitor',false);
  // A tab opened before a release asks for a page file that the release removed.
  let missing = 1, pageRequests = 0;
  const released = createServer((req,res)=>{
    if (/\/assets\/Signin-[^/]*\.js/.test(req.url)) {
      pageRequests++;
      if (missing-- > 0) { res.writeHead(404).end(); return; }
    }
    app(req,res);
  });
  await new Promise(resolve=>released.listen(0,'127.0.0.1',resolve));
  try {
    await withChrome(async ({call,evaluate,waitFor})=>{
      const at = 'http://127.0.0.1:' + released.address().port;
      await call('Network.setCacheDisabled',{cacheDisabled:true});
      const open = async ()=>{
        await call('Page.navigate',{url:at+'/about'});
        await waitFor("location.pathname==='/about' && !!document.querySelector('.mast-sign-in')");
        await evaluate("window.oldTab=true; document.querySelector('.mast-sign-in').click()");
      };
      await open();
      await waitFor("location.pathname==='/sign-in' && !!document.querySelector('input[type=password]')");
      assert.equal(await evaluate('window.oldTab===undefined'),true);
      assert.equal(pageRequests,2);
      missing = Infinity; pageRequests = 0;
      await open();
      await waitFor("!!document.querySelector('.utility-page [role=alert]') && !!document.querySelector('.mast-sign-in')");
      assert.equal(pageRequests,2,'One automatic reload, never a loop');
      await evaluate("document.querySelector('header a[href=\"/\"]').click()");
      await waitFor("location.pathname==='/' && !document.querySelector('[role=alert]')");
      await evaluate('history.back()');
      await waitFor("location.pathname==='/sign-in' && !!document.querySelector('.utility-page [role=alert]')");
      missing = 0;
      await evaluate("document.querySelector('.utility-page button').click()");
      await waitFor("!!document.querySelector('input[type=password]')");
    });
  } finally { await new Promise(resolve=>released.close(resolve)); }
  console.log('Passed recovery of old tabs after a release and the message when a page cannot load.');
  await request('/api/post/sections');
  await withChrome(async ({call,evaluate,waitFor})=>{
    async function fill(selector,value) {
      await evaluate('var input=document.querySelector('+JSON.stringify(selector)+');'+
        'Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input),"value").set.call(input,'+JSON.stringify(value)+');'+
        'input.dispatchEvent(new Event(input.tagName==="SELECT"?"change":"input",{bubbles:true}))');
    }
    const visibility = value=>fill('select[name=visibility]',value);
    const submit = ()=>evaluate("document.querySelector('.editor-grid').requestSubmit()");
    await call('Network.enable');
    await call('Network.setCookie',{name:'access_token',value:author.cookie.split('=')[1],url:origin,httpOnly:true});
    // New visitors follow the device theme, so fix it instead of inheriting this computer's.
    await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'light'}]});
    await call('Page.navigate',{url:origin+'/posts/road'});
    await waitFor("!!document.querySelector('.reader-tools') && document.documentElement.classList.contains('light')");
    const account = {_id:author.user.id,role:'creator',username:author.user.username,email:author.user.email};
    const persisted = JSON.stringify({user:JSON.stringify({currentUser:account}),_persist:JSON.stringify({version:2,rehydrated:true})});
    await evaluate('localStorage.setItem("persist:root",'+JSON.stringify(persisted)+');localStorage.setItem("vite-ui-theme","dark")');
    await call('Page.reload');
    await waitFor("!!document.querySelector('.reader-tools button[aria-pressed]:enabled')");
    assert.ok(await evaluate("document.documentElement.classList.contains('dark')"));
    assert.equal(await evaluate('document.title'),'Travel & time | Scribeway');
    await waitFor("document.querySelectorAll('.comment-card').length===15");
    await evaluate("document.querySelector('.comment-card button.icon-action').click()");
    await waitFor("document.querySelector('.comment-card button.icon-action')?.ariaPressed==='true'");
    await evaluate("location.hash='discussion'");
    await waitFor("location.hash==='#discussion'");
    await evaluate("document.querySelector('#discussion > button').click()");
    await waitFor("document.querySelectorAll('.comment-card').length===20");
    assert.ok(await evaluate("document.querySelector('link[rel=canonical]')?.href.endsWith('/posts/road')"));
    assert.equal(await evaluate("document.querySelector('.comment-card strong').textContent"),reader.user.username);
    await evaluate("document.querySelector('.article-author a').click()");
    await waitFor("document.querySelector('.author-profile p')?.textContent==='Field notes from the road.'");
    await evaluate("document.querySelector('.story-card a[href*=posts]').click()");
    await waitFor("!!document.querySelector('.reading-progress')");
    await evaluate("scrollTo(0,document.body.scrollHeight)");
    await waitFor("document.querySelector('.reading-progress').style.transform==='scaleX(1)'");
    await evaluate("document.querySelector('.reader-tools button[aria-pressed]').click()");
    await waitFor("!!document.querySelector('.reader-tools a')");
    await evaluate("document.querySelector('.reader-tools a').click()");
    await waitFor("!!document.querySelector('.saved-stories a')");
    await evaluate("document.querySelector('.saved-stories a').click()");
    await waitFor("document.title==='Travel & time | Scribeway' && document.querySelector('.reader-tools button')?.ariaPressed==='true'");
    await call('Page.navigate',{url:origin+'/dashboard?tab=profile'});
    await waitFor("document.querySelector('#bio')?.value==='Field notes from the road.'");
    await fill('#bio','A new public biography.');
    await evaluate("document.querySelector('.profile-panel form').requestSubmit()");
    await waitFor("document.querySelector('.profile-panel')?.textContent.includes('successfully')");
    assert.equal((await request('/api/post/cards?author='+author.user.id)).author.bio,'A new public biography.');
    await call('Page.navigate',{url:origin+'/dashboard?tab=posts'});
    await waitFor("!!document.querySelector('.row-actions a:nth-child(2)')");
    await evaluate("document.querySelector('.row-actions a:nth-child(2)').click()");
    await waitFor("document.querySelector('.headline-input')?.value==='Copy of The long road'");
    assert.equal(await evaluate("document.querySelector('select[name=visibility]').value"),'draft');
    await fill('[name=customSlug]','private-copy');
    await fill('.editor-seo input','A custom page title');
    await submit();
    await waitFor("location.pathname.startsWith('/update-post/') && !!document.querySelector('.headline-input')");
    const copyId = await evaluate("location.pathname.split('/').pop()");
    const copy = async () => (await request('/api/post/workspace?postId='+copyId,author)).posts[0];
    assert.equal((await copy()).slug,'private-copy');
    assert.equal((await copy()).seoTitle,'A custom page title');
    await visibility('scheduled');
    await waitFor("!!document.querySelector('[type=datetime-local]')");
    const tomorrow = await evaluate("var date=new Date(Date.now()+86400000);new Date(date-date.getTimezoneOffset()*60000).toISOString().slice(0,16)");
    await fill('[type=datetime-local]',tomorrow);
    await submit();
    await waitFor("document.querySelector('.field-success')?.textContent==='Publication scheduled.'");
    assert.equal((await copy()).publishedAt,await evaluate("new Date(document.querySelector('[type=datetime-local]').value).toISOString()"));
    await request('/posts/private-copy',null,'GET',null,404);
    await visibility('archived');
    await submit();
    await waitFor("document.querySelector('.field-success')?.textContent==='Article archived.'");
    assert.equal((await copy()).status,'archived');
    await evaluate("document.querySelector('.back-link').click()");
    await waitFor("!!document.querySelector('.workspace .filter-chip')");
    await evaluate("[...document.querySelectorAll('.workspace .filter-chip')].find(chip=>chip.textContent==='Archived').click()");
    await waitFor("document.querySelectorAll('tbody tr').length===1 && document.querySelector('tbody').textContent.includes('Copy of')");
    for (const width of [375,768,1280]) {
      await call('Emulation.setDeviceMetricsOverride',{width,height:820,deviceScaleFactor:1,mobile:false});
      assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'),'Workspace overflow at '+width);
    }
    await call('Page.navigate',{url:origin+'/update-post/'+story._id});
    await waitFor("!!document.querySelector('.headline-input')");
    await fill('.headline-input','Revised story');
    await fill('[name=seriesName]','Road trips');
    await waitFor("!!document.querySelector('[name=seriesPart]')");
    await fill('[name=seriesPart]','1');
    await visibility('working');
    await waitFor("document.querySelector('.editor-details').textContent.includes('Save private edits')");
    await evaluate("document.querySelector('.editor-grid').requestSubmit()");
    await waitFor("document.querySelector('.field-success')?.textContent.includes('Private edits saved')");
    assert.equal((await request(detail)).posts[0].title,story.title);
    await call('Page.reload');
    await waitFor("document.querySelector('.headline-input')?.value==='Revised story'");
    await visibility('published');
    await evaluate("document.querySelector('.editor-grid').requestSubmit()");
    await waitFor("document.querySelector('.reader-lead h1')?.textContent==='Revised story'");
    const result = (await request(workspace,author)).posts[0];
    assert.equal(result.workingCopy,undefined);
    assert.equal(result.previousRevision.title,story.title);
    assert.equal(result.series.part,1);
    const addPart = (actor,title,part,status,code=201) => request('/api/post/create',actor,'POST',{
      title,series:{name:' road  TRIPS ',part},status,content:'<p>Travel</p>',
      publishedAt:new Date(Date.now()+60000).toISOString()
    },code);
    await addPart(author,'Bad position',0,'draft',400);
    await addPart(author,'Duplicate position',1,'published',409);
    await addPart(author,'Private chapter',2,'draft');
    await addPart(author,'Later chapter',3,'scheduled');
    await addPart(author,'Old chapter',4,'archived');
    await addPart(other,'Another author',2,'published');
    const fifth = await addPart(author,'Fifth chapter',5,'published');
    const path = '/api/post/cards?author='+author.user.id+'&series=Road+trips';
    assert.deepEqual((await request(path)).posts.map(row=>row.series.part),[1,5]);
    assert.deepEqual((await request(path+'&after=1')).posts.map(row=>row.series.part),[5]);
    await request('/api/post/cards?series=Road+trips',null,'GET',null,400);
    const markup = await request('/posts/road');
    assert.ok(markup.includes('/posts/'+fifth.slug));
    assert.doesNotMatch(markup,/Private chapter|Later chapter|Old chapter|Another author/);
    await call('Page.reload');
    await waitFor("document.querySelector('.series-nav [rel=next]')?.textContent.includes('Fifth chapter')");
    await evaluate("document.querySelector('.series-nav [rel=next]').click()");
    await waitFor("document.querySelector('.series-nav [rel=prev]')?.textContent.includes('Revised story')");
    await evaluate("document.querySelector('.series-byline a').click()");
    await waitFor("document.querySelectorAll('.story-card').length===2 && location.search.includes('series=')");
    console.log('Passed author-scoped series, private part gaps, duplicates and direct and SPA navigation.');
    await call('Page.navigate',{url:origin+'/update-post/'+story._id});
    await waitFor("!!document.querySelector('.editor-details select:not([name])')");
    await fill('.editor-details select:not([name])','0');
    await waitFor("document.querySelector('.headline-input')?.value==='The long road'");
    await submit();
    await waitFor("document.querySelector('.reader-lead h1')?.textContent==='The long road'");
    assert.equal((await request(detail)).posts[0].series,null);
    const src = 'https://media.example.test/cover.png';
    const inline = 'https://media.example.test/inline.png?version=1&size=2';
    const source = await request('/api/post/create',author,'POST',{
      title:'Photo source',image:src,imageAlt:'Clouds',imageCredit:'Staff',
      content:'<p>Private source text<img src="https://media.example.test/inline.png?version=1&amp;size=2" alt="Sunset"></p>'
    },201);
    await request('/api/post/media',null,'GET',null,401);
    await request('/api/post/media',reader,'GET',null,403);
    await request('/api/post/media?before=bad',author,'GET',null,400);
    assert.deepEqual((await request('/api/post/media',other)).images,[]);
    const media = await request('/api/post/media',author);
    assert.deepEqual(media.images.map(item=>item.src),[src,inline]);
    assert.ok(!JSON.stringify(media).includes('Private source text'));
    await call('Page.navigate',{url:origin+'/update-post/'+copyId});
    await waitFor("!!document.querySelector('button[aria-haspopup=dialog]:not([aria-disabled])') && !!document.querySelector('.headline-input')");
    const openMedia = async index=>{
      await evaluate("document.querySelector('.editor-details button[aria-haspopup=dialog]').click()");
      await waitFor("document.querySelectorAll('.media-library[open] .media-grid button').length===2");
      await evaluate("document.querySelectorAll('.media-grid button')["+index+"].click()");
      await waitFor("!!document.querySelector('.media-selection input')");
    };
    await openMedia(0);
    // Reopening before the browser reports the close must still load the images.
    await evaluate("document.querySelector('.media-library header button').click();document.querySelector('.editor-details button[aria-haspopup=dialog]').click()");
    await waitFor("document.querySelectorAll('.media-library[open] .media-grid button').length===2");
    await evaluate("document.querySelector('.media-grid button').click()");
    await waitFor("!!document.querySelector('.media-selection input')");
    assert.equal(await evaluate("document.querySelector('.media-selection input').value"),'Clouds');
    await evaluate("document.querySelector('.media-selection button').click()");
    await waitFor("!!document.querySelector('.cover-thumb')");
    await openMedia(1);
    await fill('.media-selection input','Evening light');
    await evaluate("document.querySelectorAll('.media-selection button')[1].click()");
    await waitFor("document.querySelector('.ql-editor img')?.alt==='Evening light'");
    await submit();
    await waitFor("document.querySelector('.field-success')?.textContent==='Article archived.'");
    const reused = await copy();
    assert.equal(reused.image,src);
    assert.equal(reused.imageCredit,'Staff');
    assert.match(reused.content,/Evening light/);
    assert.equal((await request('/api/post/workspace?postId='+source._id,author)).posts[0].imageAlt,'Clouds');
    assert.equal((await request('/api/post/media',author)).images.length,2);
    await openMedia(0);
    await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
    await waitFor("!document.querySelector('.media-library[open]')");
    // The same review flow on screen, as the writer and then the owner.
    async function become(actor,path) {
      await call('Network.setCookie',{name:'access_token',value:actor.cookie.split('=')[1],url:origin,httpOnly:true});
      const me = await request('/api/user/me',actor);
      const state = JSON.stringify({user:JSON.stringify({currentUser:me}),_persist:JSON.stringify({version:2,rehydrated:true})});
      // The app must not be running here, or it can save the previous person's state over this one.
      await call('Page.navigate',{url:origin+'/robots.txt'});
      await waitFor("location.pathname==='/robots.txt' && document.readyState==='complete'");
      await evaluate('localStorage.setItem("persist:root",'+JSON.stringify(state)+')');
      await call('Page.navigate',{url:origin+path});
      await waitFor('location.pathname+location.search==='+JSON.stringify(path)+" && document.readyState==='complete'");
      assert.equal(await evaluate("JSON.parse(JSON.parse(localStorage.getItem('persist:root')).user).currentUser._id"),actor.user.id);
      await evaluate('window.confirm=()=>true');
    }
    async function fits() {
      for (const width of [320,768,1280]) {
        await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
        assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'),'overflow at '+width);
      }
    }
    const options = "[...document.querySelectorAll('select[name=visibility] option')].map(option=>option.value).join()";
    const press = label=>evaluate("[...document.querySelectorAll('button')].find(button=>button.textContent.trim()==="+JSON.stringify(label)+").click()");
    const waits = await request('/api/post/create',newcomer,'POST',{title:'Evening ferry',customSlug:'evening-ferry',content:'<p>Ferry text</p>'},201);
    const editor = '/update-post/'+waits._id;
    await become(newcomer,editor);
    await waitFor("!!document.querySelector('.ql-editor') && !!document.querySelector('select[name=visibility]')");
    assert.equal(await evaluate(options),'draft,pending,archived');
    await visibility('pending');
    await waitFor("document.querySelector('.editor-details').textContent.includes('after the owner approves')");
    await submit();
    await waitFor("document.querySelector('.field-success')?.textContent.startsWith('Submitted for review.')");
    assert.equal(await evaluate("!!document.querySelector('#review-title')"),false);
    await become(boss,'/dashboard?tab=review');
    await waitFor("document.querySelector('tbody')?.textContent.includes('by test-newcomer') && document.querySelector('.workspace-nav').textContent.includes('To review (1)')");
    await fits();
    await evaluate("[...document.querySelectorAll('tbody a')].find(link=>link.textContent==='Review').click()");
    await waitFor("!!document.querySelector('#review-title') && !!document.querySelector('.ql-editor')");
    await fits();
    // Enter in a text field must not approve the post.
    assert.equal(await evaluate("document.querySelector('.editor-grid').querySelector('button:not([type=button]):not(.ql-toolbar *), input[type=submit]').textContent"),'Save, keep waiting');
    await fill('textarea[name=reviewNote]','Name the harbour.');
    await waitFor("[...document.querySelectorAll('button')].some(button=>button.textContent==='Send back' && !button.disabled)");
    await press('Send back');
    await waitFor("document.querySelector('.field-success')?.textContent.startsWith('Sent back')");
    await become(newcomer,editor);
    await waitFor("document.querySelector('.review-note')?.textContent.includes('Name the harbour.')");
    await fits();
    await waitFor("!!document.querySelector('.ql-editor')");
    await visibility('pending');
    await submit();
    await waitFor("document.querySelector('.field-success')?.textContent.startsWith('Submitted') && !document.querySelector('.review-note')");
    await become(boss,editor);
    await waitFor("!!document.querySelector('#review-title') && !!document.querySelector('.ql-editor')");
    await press('Approve and publish');
    await waitFor("location.pathname==='/posts/evening-ferry' && !!document.querySelector('.reading-column')");
    await become(newcomer,editor);
    await waitFor("!!document.querySelector('.ql-editor') && !!document.querySelector('select[name=visibility]')");
    assert.equal(await evaluate("document.querySelector('select[name=visibility]').value"),'working');
    assert.equal(await evaluate(options),'working,submitted,draft,archived');
    await fill('.headline-input','Evening ferry home');
    // Changing the writer's access must update the choices without losing unsaved text.
    for (const [direct,choices] of [[true,'working,draft,scheduled,archived,published'],[false,'working,submitted,draft,archived']]) {
      await request(access,boss,'PUT',{approved:true,direct});
      await evaluate("window.dispatchEvent(new Event('focus'))");
      await waitFor(options+'==='+JSON.stringify(choices));
      assert.equal(await evaluate("document.querySelector('.headline-input').value"),'Evening ferry home');
    }
    await visibility('submitted');
    await submit();
    await waitFor("document.querySelector('.field-success')?.textContent.startsWith('Edits submitted')");
    assert.ok(!(await request('/posts/evening-ferry')).includes('Evening ferry home'));
    await become(boss,editor);
    await waitFor("document.querySelector('#review-title')?.textContent.startsWith('Edits waiting') && document.querySelector('.headline-input').value==='Evening ferry home'");
    await press('Approve and update');
    await waitFor("location.pathname==='/posts/evening-ferry' && document.querySelector('.reader-lead h1')?.textContent==='Evening ferry home'");
    await become(boss,'/dashboard?tab=users');
    const row = "[...document.querySelectorAll('tbody tr')].find(item=>item.textContent.includes('test-newcomer'))";
    await waitFor(row+"?.textContent.includes('Posts reviewed')");
    await evaluate(row+".querySelectorAll('button')[1].click()");
    await waitFor(row+".textContent.includes('Publishes directly')");
    assert.equal((await request('/api/user/me',newcomer)).canPublish,true);
    await fits();
    await request('/api/post/deletepost/'+waits._id+'/'+boss.user.id,boss,'DELETE');
    // Asking to write is offered in the footer and the profile menu. Signing in on the way leads back to the form.
    const menuItems = async ()=>{
      await waitFor("!!document.querySelector('[aria-label=\"Account menu\"]')");
      await evaluate("(()=>{const menu=document.querySelector('[aria-label=\"Account menu\"]');menu.focus();menu.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))})()");
      await waitFor("document.querySelectorAll('[role=menuitem]').length>3");
      assert.equal(await evaluate("getComputedStyle(document.body).overflow"),'visible','Opening the menu must not hide the scroll bar');
    };
    const inMenu = text=>"[...document.querySelectorAll('[role=menuitem]')].find(item=>item.textContent==="+JSON.stringify(text)+")";
    const footerLink = "document.querySelector('footer a[href=\"/dashboard?tab=write\"]')";
    await User.create({username:'test-asker',email:'asker@example.test',password:bcryptjs.hashSync('harbour-lamp-9',4)});
    await call('Network.clearBrowserCookies'); await evaluate('localStorage.clear()');
    await call('Page.navigate',{url:origin+'/how-we-write'});
    await waitFor("!!document.querySelector('.mast-sign-in') && !!"+footerLink);
    await fits();
    await evaluate(footerLink+'.click()');
    await waitFor("location.pathname==='/sign-in' && !!document.querySelector('input[type=password]')");
    await fill('input[type=email]','asker@example.test');
    await fill('input[type=password]','harbour-lamp-9');
    await evaluate("document.querySelector('input[type=password]').form.requestSubmit()");
    await waitFor("location.pathname+location.search==='/dashboard?tab=write' && !!document.querySelector('textarea[name=message]')");
    // The same way back works from an article.
    const back = await request('/api/post/create',author,'POST',{title:'Way back',customSlug:'way-back',content:'<p>x</p>',status:'published'},201);
    await call('Network.clearBrowserCookies'); await evaluate('localStorage.clear()');
    await call('Page.navigate',{url:origin+'/posts/way-back'});
    await waitFor("!!document.querySelector('.reader-tools a[href=\"/sign-in\"]')");
    await evaluate("document.querySelector('.reader-tools a[href=\"/sign-in\"]').click()");
    await waitFor("location.pathname==='/sign-in' && !!document.querySelector('input[type=password]')");
    await fill('input[type=email]','asker@example.test');
    await fill('input[type=password]','harbour-lamp-9');
    await evaluate("document.querySelector('input[type=password]').form.requestSubmit()");
    await waitFor("location.pathname==='/posts/way-back' && !!document.querySelector('.reader-tools button[aria-pressed]')");
    await request('/api/post/deletepost/'+back._id+'/'+author.user.id,author,'DELETE');
    await become(author,'/about');
    await menuItems();
    assert.deepEqual(await evaluate("[!!"+footerLink+",!!"+inMenu('Write for us')+",!!"+inMenu('Write requests')+"]"),[false,false,false]);
    await become(guest,'/settings');
    await menuItems();
    await evaluate(inMenu('Write for us')+'.click()');
    await waitFor("location.search==='?tab=write' && !!document.querySelector('textarea[name=message]')");
    // The owner's answer, on screen.
    await become(guest,'/about');
    await waitFor("!!document.querySelector('a[href=\"/dashboard?tab=write\"]')");
    await evaluate("document.querySelector('a[href=\"/dashboard?tab=write\"]').click()");
    await waitFor("!!document.querySelector('textarea[name=message]')");
    await fill('textarea[name=message]','I write about night trains.');
    await waitFor("[...document.querySelectorAll('button')].some(button=>button.textContent==='Send request' && !button.disabled)");
    await press('Send request');
    await waitFor("document.querySelector('.request-message')?.textContent==='I write about night trains.'");
    await fits();
    await become(boss,'/dashboard?tab=requests');
    await menuItems();
    await waitFor('!!'+inMenu('Write requests (1)'));
    await evaluate("document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
    await waitFor("document.querySelector('.request-list')?.textContent.includes('test-guest') && document.querySelector('.workspace-nav').textContent.includes('Write requests (1)')");
    await fits();
    await press('Approve');
    await waitFor("document.querySelector('.field-success')?.textContent.startsWith('test-guest can now write') && !document.querySelector('.request-list') && !document.querySelector('.workspace-nav').textContent.includes('Write requests (')");
    await become(guest,'/about');
    await waitFor("document.querySelector('.notice-count')?.textContent==='1'");
    await fits();
    await call('Emulation.setDeviceMetricsOverride',{width:320,height:900,deviceScaleFactor:1,mobile:false});
    // One row is at most 72 pixels. The size change can take a moment to apply.
    await waitFor("innerWidth===320 && document.querySelector('.mast-top').offsetHeight<80");
    await evaluate("document.querySelector('.notice-bell').click()");
    await waitFor("document.querySelector('.notice-list')?.textContent.includes('You can now write here') && !document.querySelector('.notice-count') && !!document.querySelector('.notice-new')");
    await fits();
    await call('Page.reload');
    await waitFor("!!document.querySelector('.notice-list') && !document.querySelector('.notice-new')");
    await evaluate("document.querySelector('.notice-list a').click()");
    await waitFor("location.pathname==='/create-post'");
    await become(guest,'/dashboard?tab=write');
    await waitFor("!!document.querySelector('.workspace-nav a.solid-action') && !!document.querySelector('.profile-panel')");
    // The scoring page appears once the owner writes it.
    const scored = await request('/api/post/create',author,'POST',{title:'Scored',customSlug:'scored',content:'<p>x</p>',format:'review',review:{kind:'game',score:8},status:'published'},201);
    await become(boss,'/dashboard?tab=site');
    await waitFor("!!document.querySelector('textarea[name=scoring]')");
    assert.equal(await evaluate("!!document.querySelector('footer a[href=\"/how-we-score\"]')"),false);
    await fill('textarea[name=scoring]','Ten is rare.\n\nFive is average.');
    await press('Save site settings');
    await waitFor("!!document.querySelector('footer a[href=\"/how-we-score\"]')");
    await call('Page.navigate',{url:origin+'/posts/scored'});
    await waitFor("!!document.querySelector('.review-panel a[href=\"/how-we-score\"]')");
    await evaluate("document.querySelector('.review-panel a[href=\"/how-we-score\"]').click()");
    await waitFor("location.pathname==='/how-we-score' && document.querySelector('main').textContent.includes('Five is average.') && document.title.startsWith('How we score')");
    await fits();
    await request('/api/site',boss,'PUT',site);
    await request('/api/post/deletepost/'+scored._id+'/'+boss.user.id,boss,'DELETE');
    console.log('Passed asking to write and the scoring page on screen.');
    // Uploads against a local stand-in that checks signatures like Cloudinary.
    const stored = [];
    const cloud = createServer(async (req,res)=>{
      res.setHeader('Access-Control-Allow-Origin','*');
      if (req.method==='OPTIONS') return res.end();
      const parts = []; for await (const part of req) parts.push(part);
      const form = await new Response(Buffer.concat(parts),{headers:{'content-type':req.headers['content-type']}}).formData();
      const {file,api_key,signature:sent,...fields} = Object.fromEntries(form);
      const valid = api_key==='123456' && sent===signature(fields,'stand-in');
      const bytes = file?.arrayBuffer && Buffer.from(await file.arrayBuffer());
      const chunk = bytes?.toString('latin1',12,16);
      const side = chunk==='VP8 ' ? bytes.readUInt16LE(26)&0x3fff : chunk==='VP8X' ? bytes.readUIntLE(24,3)+1 : 0;
      const image = {side,action:req.url.split('/').at(-1),id:fields.public_id,size:file?.size,type:file?.type};
      if (valid) stored.push(image);
      res.statusCode = valid ? 200 : 401;
      res.end(JSON.stringify(valid ? {public_id:image.id,secure_url:'https://res.cloudinary.com/test-cloud/image/upload/v1/'+image.id+'.png'} : {error:{message:'Invalid Signature'}}));
    }).listen(0,'127.0.0.1');
    await new Promise(resolve=>cloud.once('listening',resolve));
    const standIn = 'http://127.0.0.1:'+cloud.address().port;
    const realFetch = globalThis.fetch;
    const savedUrl = process.env.CLOUDINARY_URL;
    try {
      globalThis.fetch = (url,options)=>realFetch(String(url).replace('https://api.cloudinary.com',standIn),options);
      const divert = ()=>evaluate("(()=>{const open=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(method,url,...rest){return open.call(this,method,String(url).replace('https://api.cloudinary.com',"+JSON.stringify(standIn)+"),...rest)}})()");
      const pick = (selector,type='image/png')=>evaluate("(()=>{const files=new DataTransfer();files.items.add(new File([new Uint8Array(2000)],'photo',{type:"+JSON.stringify(type)+"}));const input=document.querySelector("+JSON.stringify(selector)+");input.files=files.files;input.dispatchEvent(new Event('change',{bubbles:true}))})()");
      await request('/api/site/images',author,'GET',null,403);
      await request('/api/site/images/test',author,'POST',{provider:'cloudinary'},403);
      await request('/api/auth/image-upload',null,'POST',{kind:'avatars'},401);
      delete process.env.CLOUDINARY_URL;
      await become(boss,'/dashboard?tab=site');
      await waitFor("document.querySelector('.storage-choice')?.textContent.includes('Not set up yet')");
      assert.equal(await evaluate("document.querySelector('.storage-choice input[value=cloudinary]').disabled"),true);
      process.env.CLOUDINARY_URL = 'cloudinary://123456:stand-in@test-cloud';
      await call('Page.reload');
      await waitFor("document.querySelector('.storage-choice')?.textContent.includes('Connected to test-cloud')");
      assert.equal(await evaluate("document.body.textContent.includes('stand-in')"),false);
      await evaluate("document.querySelector('.storage-choice input[value=cloudinary]').click()");
      await press('Test Cloudinary');
      await waitFor("document.querySelector('.storage-choice').textContent.includes('Cloudinary works.')");
      assert.deepEqual(stored.splice(0).map(item=>item.action),['upload','destroy']);
      await fits();
      await press('Save site settings');
      await waitFor("document.querySelector('.site-settings').textContent.includes('Saved. Visitors')");
      assert.equal((await request('/api/site')).imageStorage,'cloudinary');
      await become(author,'/create-post');
      await waitFor("!!document.querySelector('.ql-editor')");
      await divert();
      await pick('input[accept="image/*"]');
      // This browser cannot load the picture, so read the address kept in the unsaved draft.
      await waitFor("Object.values(sessionStorage).join().includes('https://res.cloudinary.com/test-cloud/image/upload/c_limit,w_1600/f_auto,q_auto/v1/scribeway/covers/')");
      await pick('input[accept^="image/jpeg"]','image/gif');
      await waitFor("!!document.querySelector('dialog[open] input[name=image-alt]')");
      await fits();
      await evaluate("document.querySelector('dialog[open] header button').click()");
      await waitFor("!document.querySelector('dialog[open]')");
      await waitFor("!!document.querySelector('.ql-editor img[src^=\"https://res.cloudinary.com/test-cloud/image/upload/v1/scribeway/covers/\"]')");
      assert.deepEqual(stored.splice(0).map(item=>[item.id.split('/')[2],item.size,item.type]),[[author.user.id,2000,'image/png'],[author.user.id,2000,'image/gif']]);
      // A photo larger than the stored limit is shrunk in the browser. A gallery and pasted pictures land at the cursor.
      await evaluate("window.photo=(width,height,name)=>new Promise(done=>{const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const context=canvas.getContext('2d');const data=context.createImageData(width,height);for(let i=0;i<data.data.length;i++)data.data[i]=i%4===3?255:Math.random()*255;context.putImageData(data,0,0);canvas.toBlob(blob=>done(new File([blob],name,{type:'image/jpeg'})),'image/jpeg',.95)});window.give=(...files)=>{const list=new DataTransfer();files.forEach(file=>list.items.add(file));const input=document.querySelector('input[accept^=\"image/jpeg\"]');input.files=list.files;input.dispatchEvent(new Event('change',{bubbles:true}))};photo(4000,3000,'big.jpg').then(file=>{window.bigSize=file.size;give(file)});1");
      await waitFor("!!document.querySelector('dialog[open] input[name=image-alt]')");
      const [big] = stored.splice(0);
      assert.ok(await evaluate('window.bigSize')>8*1024*1024,'the test photo is over the stored limit');
      assert.deepEqual([big.type,big.side],['image/webp',2560]);
      assert.ok(big.size<8*1024*1024);
      await fill('input[name=image-alt]','The harbour');
      await evaluate("document.querySelector('input[name=image-width][value=\"50%\"]').click()");
      await press('Save image');
      await waitFor("document.querySelectorAll('.ql-editor p > img[alt=\"The harbour\"][width=\"50%\"]').length===1");
      await evaluate("Promise.all([1,2,3].map(n=>photo(60,40,n+'.jpg'))).then(files=>give(...files));1");
      await waitFor("document.querySelectorAll('.ql-editor .box-gallery > img').length===3 && document.body.textContent.includes('3 images added.')");
      await evaluate("document.querySelectorAll('.box-gallery img')[1].click()");
      await waitFor("!!document.querySelector('dialog[open] input[name=image-alt]') && !document.querySelector('dialog[open] input[name=image-width]')");
      await fill('input[name=image-alt]','Second shot');
      await press('Save image');
      await waitFor("document.querySelectorAll('.box-gallery img')[1].alt==='Second shot'");
      // Replacing keeps the place and size, and asks for a new description.
      const swap = async (selector,at)=>{
        const picture = "document.querySelectorAll("+JSON.stringify(selector)+")["+at+"]";
        const before = await evaluate(picture+'.src');
        await evaluate(picture+'.click()');
        await waitFor("!!document.querySelector('dialog[open] input[name=replace-image]')");
        await pick('input[name=replace-image]','text/plain');
        await waitFor("!!document.querySelector('dialog[open] [role=alert]')?.textContent");
        assert.equal(await evaluate(picture+'.src'),before);
        await pick('input[name=replace-image]','image/gif');
        await waitFor(picture+".src!=="+JSON.stringify(before)+" && document.querySelector('dialog[open] input[name=image-alt]')?.value==='' && !document.querySelector('dialog[open] [role=alert]')");
        assert.equal(await evaluate("document.querySelector('dialog[open] .option-image').src==="+picture+'.src'),true);
      };
      await swap('.ql-editor p > img[width="50%"]',0);
      await fits();
      await fill('input[name=image-alt]','The harbour');
      await press('Save image');
      await waitFor("document.querySelectorAll('.ql-editor p > img[alt=\"The harbour\"][width=\"50%\"]').length===1");
      await swap('.ql-editor .box-gallery > img',2);
      await evaluate("document.querySelector('dialog[open] header button').click()");
      assert.deepEqual(await evaluate("[document.querySelectorAll('.ql-editor .box-gallery > img').length,document.querySelectorAll('.box-gallery img')[1].alt]"),[3,'Second shot']);
      await evaluate("photo(60,40,'pasted.jpg').then(file=>{const clip=new DataTransfer();clip.items.add(file);const area=document.querySelector('.ql-editor');area.focus();getSelection().selectAllChildren(area);getSelection().collapseToEnd();area.dispatchEvent(new ClipboardEvent('paste',{clipboardData:clip,bubbles:true,cancelable:true}))});1");
      await waitFor("!!document.querySelector('dialog[open] input[name=image-alt]')");
      await evaluate("document.querySelector('dialog[open] header button').click()");
      await waitFor("document.querySelectorAll('.ql-editor img').length===6");
      await press('Add a video');
      await waitFor("!!document.querySelector('dialog[open] input[name=video-link]')");
      await fill('input[name=video-link]','https://example.test/page');
      await press('Add video');
      await waitFor("document.querySelector('dialog[open] [role=alert]')?.textContent.startsWith('Paste a YouTube')");
      await fill('input[name=video-link]','https://youtu.be/dQw4w9WgXcQ?t=30');
      await press('Add video');
      await waitFor("!document.querySelector('dialog[open]') && !!document.querySelector('.ql-editor a[href^=\"https://youtu.be/\"]')");
      await fits();
      stored.length = 0;
      // The section is a real list with every section in it, and a new one can be typed.
      await waitFor("[...document.querySelectorAll('select[name=section] option')].some(option=>option.value==='travel')");
      assert.deepEqual(await evaluate("[document.querySelector('select[name=section]').value,[...document.querySelectorAll('select[name=section] option')].some(option=>option.value==='gaming')]"),['uncategorized',true]);
      await fill('select[name=section]','+new');
      await waitFor("document.activeElement?.name==='new-section'");
      await fill('input[name=new-section]','Harbour Life');
      // A new cover drops the old one's description.
      await pick('input[accept="image/*"]');
      await waitFor("[...document.querySelectorAll('button')].some(button=>button.textContent==='Replace cover' && !button.disabled)");
      await fill('.editor-details input[maxlength="300"]','Old cover');
      // The article takes its accent from the cover.
      await evaluate("(()=>{const canvas=document.createElement('canvas');canvas.width=canvas.height=80;const pen=canvas.getContext('2d');pen.fillStyle='#101214';pen.fillRect(0,0,80,80);pen.fillStyle='#1f9e8f';pen.fillRect(0,0,80,30);canvas.toBlob(blob=>{const list=new DataTransfer();list.items.add(new File([blob],'teal.png',{type:'image/png'}));const input=document.querySelector('input[accept=\"image/*\"]');input.files=list.files;input.dispatchEvent(new Event('change',{bubbles:true}))})})()");
      await waitFor("/\"imageColor\":\"#[0-9a-f]{6}\"/.test(Object.values(sessionStorage).join())");
      await waitFor("document.querySelector('.editor-details input[maxlength=\"300\"]').value===''");
      await fill('.headline-input','Harbour in pictures');
      await visibility('published');
      await submit();
      await waitFor("location.pathname==='/posts/harbour-in-pictures' && !!document.querySelector('.post-content .gallery')");
      assert.deepEqual(await evaluate("[document.querySelectorAll('.gallery .zoom').length,document.querySelector('.zoom.sized').style.width,document.querySelectorAll('.post-content .zoom').length,document.querySelectorAll('.post-content iframe').length]"),[3,'50%',6,0]);
      await evaluate("document.querySelectorAll('.gallery .zoom')[1].click()");
      await waitFor("document.querySelector('.image-viewer[open]')?.textContent.includes('2 of 3 Second shot')");
      await call('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});
      await waitFor("document.querySelector('.image-viewer').textContent.includes('3 of 3')");
      await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
      await waitFor("!document.querySelector('.image-viewer') && document.activeElement===document.querySelectorAll('.gallery .zoom')[1]");
      await evaluate("document.querySelector('.video-play').click()");
      await waitFor("document.querySelector('.video iframe')?.src==='https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&start=30'");
      await fits();
      const {posts:[pictures]} = await request('/api/post/getposts?slug=harbour-in-pictures');
      assert.equal(pictures.category,'harbour life');
      assert.match(pictures.imageColor,/^#[0-9a-f]{6}$/);
      assert.ok(await evaluate("getComputedStyle(document.querySelector('.reader-page article')).getPropertyValue('--page-accent').trim().startsWith('#')"));
      assert.ok(pictures.content.includes('class="box-gallery"') && !pictures.content.includes('iframe'));
      // Unsaved work locks the article. Clicking a picture leads to the choice instead of dead buttons.
      const count = total=>waitFor("document.querySelectorAll('.ql-editor img').length==="+total);
      const remove = async ()=>{
        await evaluate("document.querySelector('.ql-editor img').click()");
        await waitFor("!!document.querySelector('dialog[open]')");
        await press('Remove from article');
        await waitFor("!document.querySelector('dialog[open]')");
      };
      await call('Page.navigate',{url:origin+'/update-post/'+pictures._id});
      await count(6);
      await remove(); await count(5);
      await waitFor("Object.keys(sessionStorage).some(key=>key.includes("+JSON.stringify(pictures._id)+"))");
      await call('Page.navigate',{url:origin+'/update-post/'+pictures._id});
      await waitFor("!!document.querySelector('.editor-recovery')");
      await count(6);
      await evaluate("document.querySelector('.ql-editor img').click()");
      await waitFor("document.activeElement?.textContent==='Recover work'");
      assert.equal(await evaluate("!!document.querySelector('dialog[open]')"),false);
      await fits();
      await press('Recover work');
      await count(5);
      await remove(); await count(4);
      // The full page preview shows private edits to the author and the owner only, and records nothing.
      const secret = await request('/api/post/create',author,'POST',{title:'Quiet harbour',customSlug:'quiet-harbour',status:'draft',format:'review',subject:'Harbour',
        review:{kind:'game',score:8.4,verdict:'Calm'},content:'<h2>First</h2><p onclick="steal()">Draft words</p><p>https://youtu.be/dQw4w9WgXcQ</p><ul><li data-list="unchecked"><strong>Lamp</strong> light it</li></ul>'},201);
      const hidden = '/api/post/workspace?view=preview&postId='+secret._id;
      await request(hidden,null,'GET',null,401);
      const shown = (await request(hidden,boss)).posts[0];
      assert.equal(shown.byline,author.user.username);
      assert.ok(shown.content.includes('Draft words') && !shown.content.includes('steal'));
      assert.deepEqual((await request(hidden,outsider)).posts,[]);
      await request(hidden,visitor,'GET',null,403);
      const page = await fetch(origin+'/preview/'+secret._id);
      assert.deepEqual([page.status,page.headers.get('x-robots-tag'),page.headers.get('cache-control')],[200,'noindex','private, no-store']);
      assert.ok(!(await page.text()).includes('Quiet harbour'));
      await request('/posts/quiet-harbour',null,'GET',null,404);
      await call('Page.navigate',{url:origin+'/update-post/'+secret._id});
      await waitFor("document.querySelector('.full-preview a')?.getAttribute('href')==="+JSON.stringify('/preview/'+secret._id));
      await call('Page.navigate',{url:origin+'/preview/'+secret._id});
      await waitFor("document.querySelector('.reader-lead h1')?.textContent==='Quiet harbour' && document.title==='Preview: Quiet harbour'");
      await waitFor("document.querySelector('.preview-bar').textContent.includes('Readers can’t see this.') && document.querySelector('.reader-lead .score-ring')?.textContent==='8.4 out of 10' && !!document.querySelector('.video-play')");
      assert.equal(await evaluate("document.querySelectorAll('.discussion, .reader-tools button').length"),0);
      await fits();
      await evaluate("document.querySelector('input[data-check]').click()");
      assert.equal(await evaluate("Object.entries(localStorage).some(([key,value])=>key.startsWith('scribeway-progress') && value.includes('Quiet'))"),false);
      // A save in the editor's tab appears when the writer comes back.
      await request('/api/post/updatepost/'+secret._id+'/'+author.user.id,author,'PUT',{...secret,title:'Quiet harbour at night'});
      await evaluate("window.dispatchEvent(new Event('focus'))");
      await waitFor("document.querySelector('.reader-lead h1').textContent==='Quiet harbour at night'");
      // Private edits to a live article show here while readers keep the old text.
      const live = (await request('/api/post/workspace?postId='+pictures._id,author)).posts[0];
      await request('/api/post/updatepost/'+pictures._id+'/'+author.user.id,author,'PUT',{...live,title:'Harbour, edited',intent:'saveWorkingCopy'});
      await call('Page.navigate',{url:origin+'/preview/'+pictures._id});
      await waitFor("document.querySelector('.reader-lead h1')?.textContent==='Harbour, edited' && document.querySelector('.preview-bar').textContent.includes('Readers still see the live version.')");
      assert.equal((await request('/api/post/getposts?slug=harbour-in-pictures')).posts[0].title,'Harbour in pictures');
      await call('Page.navigate',{url:origin+'/dashboard?tab=posts'});
      await waitFor("document.querySelectorAll('.row-actions a[href^=\"/preview/\"]').length>=2");
      await request('/api/post/deletepost/'+secret._id+'/'+boss.user.id,boss,'DELETE');
      console.log('Passed the private full page preview for drafts and edits.');
      const lesson = await request('/api/post/create',author,'POST',{title:'Notes on loops',customSlug:'loops',status:'published',
        content:'<h2>Loop</h2><p>Harbour lights</p><pre>\nfunction lamp(count) {\n  // light "them" &lt;b&gt;\n  for (let i = 0; i &lt; count; i++) console.log("on", i);\n  return true;\n}\n</pre><p><a href="https://youtu.be/dQw4w9WgXcQ">Named link</a></p>'},201);
      await call('Page.navigate',{url:origin+'/posts/loops'});
      await waitFor("!!document.querySelector('.post-content pre .hljs-keyword')");
      assert.deepEqual(await evaluate("[document.querySelector('pre').textContent.includes('// light \"them\" <b>'),document.querySelectorAll('pre b,.video').length]"),[true,0]);
      await call('Page.navigate',{url:origin+'/search?searchTerm=harbour'});
      await waitFor("document.querySelectorAll('.results-grid h2').length===2");
      assert.deepEqual(await evaluate("[document.querySelector('.results-grid h2').textContent,document.querySelector('select[name=sort]').value]"),['Harbour in pictures','relevance']);
      await evaluate("(()=>{const order=document.querySelector('select[name=sort]');order.value='desc';order.form.requestSubmit()})()");
      await waitFor("location.search.includes('sort=desc') && document.querySelector('.results-grid h2')?.textContent==='Notes on loops'");
      for (const item of [pictures,lesson]) await request('/api/post/deletepost/'+item._id+'/'+boss.user.id,boss,'DELETE');
      console.log('Passed shrinking, sizing, galleries, pasted pictures, videos, coloured code and ranked search.');
      await become(author,'/create-post');
      await waitFor("!!document.querySelector('.ql-editor')");
      await divert();
      process.env.CLOUDINARY_URL = 'cloudinary://123456:wrong@test-cloud';
      await pick('input[accept^="image/jpeg"]');
      await waitFor("document.body.textContent.includes('Image upload failed. Invalid Signature')");
      process.env.CLOUDINARY_URL = 'cloudinary://123456:stand-in@test-cloud';
      await become(guest,'/dashboard?tab=profile');
      await waitFor("!!document.querySelector('.profile-panel input[type=file]')");
      await divert();
      await pick('.profile-panel input[type=file]');
      await waitFor("!!document.querySelector('.profile-panel img[src*=\"/c_limit,h_400,w_400/f_auto,q_auto/v1/scribeway/avatars/\"]')");
      await evaluate("document.querySelector('.profile-panel form').requestSubmit()");
      await waitFor("document.body.textContent.includes('profile updated successfully')");
      assert.ok((await request('/api/user/me',guest)).profilePicture.includes('/scribeway/avatars/'+guest.user.id+'/'));
      console.log('Passed switching image storage and uploading covers, article images and profile photos.');
    } finally {
      globalThis.fetch = realFetch;
      if (savedUrl===undefined) delete process.env.CLOUDINARY_URL; else process.env.CLOUDINARY_URL = savedUrl;
      cloud.closeAllConnections(); cloud.close();
      await request('/api/site',boss,'PUT',site);
    }
    // Header panels, Trending and News on screen.
    const catalog = [];
    for (const [title,format,subject,more] of [['Port news','news','Harbour Night'],['Harbour score','review','Harbour Night',{review:{kind:'game',score:8.5}}],['Harbour help','guide','harbour night'],['Lantern help','guide','Lantern Road'],['Plain essay','essay']])
      catalog.push(await request('/api/post/create',author,'POST',{title,content:'<p>x</p>',category:'gaming',format,subject,status:'published',...more},201));
    await request('/api/post/create',author,'POST',{title:'Secret guide',content:'<p>x</p>',format:'guide',subject:'Unannounced Game',status:'draft'},201).then(post=>catalog.push(post));
    const offered = await request('/api/post/menu');
    assert.ok(offered.formats[0]==='news' && !JSON.stringify(offered).includes('Unannounced'));
    assert.deepEqual(offered.menus.guide.slice(0,2).map(item=>item.name),['Lantern Road','Harbour Night']);
    await request('/api/site',boss,'PUT',{...site,trending:[{label:'Bad',url:'//evil.test'}]},400);
    await become(boss,'/dashboard?tab=site');
    await waitFor("!!document.querySelector('input[name=trending-label-0]')");
    await fill('input[name=trending-label-0]','Best guides');
    await fill('input[name=trending-url-0]','/guides');
    await fill('textarea[name=menuPins]','harbour NIGHT');
    await press('Save site settings');
    await waitFor("document.querySelector('.site-settings').textContent.includes('Saved. Visitors') && !document.querySelector('.trending')");
    assert.equal((await request('/api/post/menu')).menus.guide[0].name,'Harbour Night');
    await become(guest,'/about');
    await call('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});
    await waitFor("document.querySelector('.trending a')?.getAttribute('href')==='/guides' && !!document.querySelector('[data-menu=guide]')");
    const shut = "!document.querySelector('.menu-panel:not([hidden])')";
    await evaluate("document.querySelector('[data-menu=guide]').focus();document.querySelector('[data-menu=guide]').click()");
    await waitFor("document.querySelector('#menu-guide:not([hidden]) .menu-blocks a')?.textContent.includes('Harbour Night')");
    assert.ok(await evaluate("(()=>{const box=document.querySelector('#menu-guide').getBoundingClientRect();return box.left>=0 && box.right<=innerWidth && box.top>=document.querySelector('.publication-mast').offsetHeight-3})()"));
    await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
    await waitFor(shut+" && document.activeElement.dataset.menu==='guide'");
    const point = selector=>evaluate("(()=>{const box=document.querySelector("+JSON.stringify(selector)+").getBoundingClientRect();return {x:box.x+box.width/2,y:box.y+box.height/2}})()").then(place=>call('Input.dispatchMouseEvent',{type:'mouseMoved',...place}));
    await point('.menu-item:has([data-menu=review])');
    await waitFor("document.querySelector('#menu-review:not([hidden])')?.textContent.includes('8.5')");
    await point('[data-menu=more]');
    await waitFor("!!document.querySelector('#menu-more:not([hidden]) a[href=\"/essays\"]') && document.querySelector('#menu-review').hidden");
    assert.ok(await evaluate("document.querySelector('#menu-more').getBoundingClientRect().right<=innerWidth && document.documentElement.scrollWidth<=innerWidth"));
    await call('Input.dispatchMouseEvent',{type:'mouseMoved',x:640,y:700});
    await waitFor(shut);
    await fits();
    await call('Emulation.setDeviceMetricsOverride',{width:320,height:700,deviceScaleFactor:1,mobile:false});
    await waitFor('innerWidth===320');
    await evaluate("document.querySelector('.mast-menu').click();document.querySelector('[data-menu=review]').click()");
    await waitFor("document.querySelector('#menu-review:not([hidden]) .menu-blocks a').offsetHeight>=44 && document.documentElement.scrollWidth<=innerWidth");
    await evaluate("document.querySelector('#menu-review .menu-blocks a').click()");
    await waitFor("location.pathname==='/subjects/harbour-night' && document.querySelector('#publication-nav').offsetHeight===0");
    await call('Page.navigate',{url:origin+'/news'});
    await waitFor("document.querySelector('h1')?.textContent==='News' && document.querySelector('.story-card')?.textContent.includes('Port news')");
    await request('/api/site',boss,'PUT',site);
    for (const post of catalog) await request('/api/post/deletepost/'+post._id+'/'+boss.user.id,boss,'DELETE');
    console.log('Passed header panels by mouse, keyboard and phone, trending links and news.');
    // A top 10 is written with ordinary headings, and picks up scores by itself.
    const scored10 = await request('/api/post/create',author,'POST',{title:'Lantern review',content:'<p>x</p>',subject:'Lantern Road',format:'review',review:{kind:'game',score:6.5},status:'published'},201);
    await become(author,'/create-post');
    await waitFor("!!document.querySelector('.ql-editor') && !!document.querySelector('input[name=format][value=list]')");
    await evaluate("document.querySelector('input[name=format][value=list]').click()");
    await waitFor("[...document.querySelectorAll('button')].some(button=>button.textContent==='Start a top 10')");
    await press('Start a top 10');
    await waitFor("document.querySelectorAll('.ql-editor h2').length===10 && ![...document.querySelectorAll('button')].some(button=>button.textContent==='Start a top 10') && getSelection().toString()==='Name this entry'");
    await fits();
    await fill('.headline-input','Best lamps');
    await visibility('published');
    await submit();
    await waitFor("document.querySelector('[role=alert]')?.textContent.includes('Name or remove the empty entries')");
    await evaluate("(()=>{const box=document.querySelector('.ql-editor');box.focus();getSelection().selectAllChildren(box);const clip=new DataTransfer();clip.setData('text/html','<p>Intro</p><h2>Second place</h2><p>Good.</p><h2>lantern road</h2><p>Best.</p><h2>Also nice:</h2><p>More.</p>');box.dispatchEvent(new ClipboardEvent('paste',{clipboardData:clip,bubbles:true,cancelable:true}))})()");
    await waitFor("document.querySelectorAll('.ql-editor h2').length===3");
    await evaluate("document.querySelector('input[name=list-order][value=down]').click()");
    await press('Add an entry');
    await waitFor("document.querySelectorAll('.ql-editor h2').length===4 && getSelection().toString()==='Name this entry'");
    await evaluate("document.execCommand('insertText',false,'Winner')");
    await waitFor("[...document.querySelectorAll('.ql-editor h2')].at(-1).textContent==='Winner'");
    await submit();
    await waitFor("location.pathname==='/posts/best-lamps' && document.querySelectorAll('.ranked').length===3");
    assert.deepEqual(await evaluate("[...document.querySelectorAll('.ranked')].map(entry=>[entry.querySelector('.rank-number').textContent,entry.querySelector('h2').textContent,entry.querySelector('.score-ring strong')?.textContent||''].join('|'))"),['3|Second place|','2|lantern road|6.5','1|Winner|']);
    assert.ok(await evaluate("document.querySelector('.rank-link a').getAttribute('href')==='/subjects/lantern-road' && document.querySelector('.article-outline').textContent.includes('2. lantern road')"));
    await fits();
    const topList = (await request('/api/post/getposts?slug=best-lamps')).posts[0];
    assert.equal(topList.listOrder,'down');
    assert.ok((await request('/posts/best-lamps')).includes('"@type":"ItemList"') && (await request('/api/post/menu')).menus.list.some(item=>item.name==='Best lamps'));
    for (const post of [scored10,topList]) await request('/api/post/deletepost/'+post._id+'/'+boss.user.id,boss,'DELETE');
    console.log('Passed writing a ranked list with scores, a countdown and unfinished entries.');
    // A reload shows nothing half-made, needs no second request for the menus, and keeps the reader's place.
    await call('Emulation.setDeviceMetricsOverride',{width:1280,height:500,deviceScaleFactor:1,mobile:false});
    await call('Page.navigate',{url:origin+'/posts/road'});
    await waitFor("!!document.querySelector('.reader-tools') && !document.documentElement.hasAttribute('data-starting')");
    assert.equal(await evaluate("performance.getEntriesByType('resource').filter(entry=>entry.name.endsWith('/api/post/menu')).length"),0);
    assert.match(await evaluate("document.querySelector('.reading-progress').style.transform || getComputedStyle(document.querySelector('.reading-progress')).transform"),/scaleX\(0|matrix\(0/);
    await evaluate('scrollTo(0,400)');
    await waitFor('scrollY===400');
    await call('Page.reload');
    await waitFor("performance.getEntriesByType('navigation')[0].type==='reload' && !!document.querySelector('.reader-tools')");
    await delay(400);
    assert.ok(await evaluate('scrollY')>300,'a reload keeps the place');
    await evaluate("document.querySelector('.publication-brand').click()");
    await waitFor("location.pathname==='/' && scrollY===0");
    // The header stays in view and looks the same on phones for everyone.
    const bars = [];
    for (const [actor,path] of [[null,'/posts/road'],[guest,'/posts/road'],[guest,'/dashboard?tab=profile'],[boss,'/about']]) {
      if (actor) await become(actor,path);
      else { await call('Network.clearBrowserCookies'); await evaluate('localStorage.clear()'); await call('Page.navigate',{url:origin+path}); await waitFor("!!document.querySelector('.mast-sign-in')"); }
      await call('Emulation.setDeviceMetricsOverride',{width:320,height:500,deviceScaleFactor:1,mobile:false});
      await waitFor("innerWidth===320 && document.querySelector('.publication-mast').offsetHeight===66 && !!document.querySelector('main') && !document.querySelector('.loading')");
      await evaluate('scrollTo(0,200)');
      await waitFor("document.documentElement.scrollHeight<700 || scrollY>100");
      bars.push(await evaluate("(()=>{const bar=document.querySelector('.publication-mast').getBoundingClientRect(),name=document.querySelector('.publication-mast .publication-brand');return [bar.top,bar.height,getComputedStyle(name).fontSize,name.scrollWidth<=name.clientWidth,document.documentElement.scrollWidth<=innerWidth].join()})()"));
      await evaluate("document.querySelector('.mast-menu').click()");
      await waitFor("document.querySelector('#publication-nav').offsetHeight>0 && document.querySelector('.publication-mast').offsetHeight===66 && document.querySelector('#publication-nav').textContent.includes('Reading settings')");
      await evaluate("document.querySelector('main').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))");
      await waitFor("document.querySelector('#publication-nav').offsetHeight===0");
    }
    assert.deepEqual(bars,Array(4).fill('0,66,18px,true,true'));
    // Interests, a subject page, a comment report and a policy page on screen.
    const lamp = await request('/api/post/create',author,'POST',{title:'Lamp review',customSlug:'lamp-review',content:'<p>x</p>',category:'lighting',subject:'Storm Lamp',format:'review',review:{kind:'product',score:9,verdict:'Bright'},status:'published'},201);
    const care = await request('/api/post/create',author,'POST',{title:'Lamp care',content:'<p>x</p>',category:'lighting',subject:'storm lamp',format:'guide',status:'published'},201);
    const crowd = []; for (const name of ['One','Two','Three']) crowd.push(await request('/api/post/create',author,'POST',{title:'Crowd '+name,content:'<p>x</p>',category:'crowd',status:'published'},201));
    const said = await request('/api/comment/create',author,'POST',{userId:author.user.id,postId:lamp._id,content:'Rude words'});
    await evaluate("localStorage.removeItem('scribeway-interests')");
    await become(guest,'/');
    await waitFor("document.querySelector('.interest-button')?.textContent==='Choose your interests' && !document.querySelector('.for-you')");
    await press('Choose your interests');
    await waitFor("!!document.querySelector('input[name=interest-topics][value=lighting]')");
    await fits();
    await evaluate("document.querySelector('input[name=interest-topics][value=lighting]').click()");
    await waitFor("document.querySelector('dialog[open]').textContent.includes('Saved to your account.')");
    assert.deepEqual((await request('/api/user/interests',guest)).interests,{topics:['lighting'],formats:[]});
    await press('Done');
    await waitFor("!document.querySelector('dialog[open]') && document.querySelectorAll('.for-you .story-card').length===2 && document.querySelector('.interest-button').textContent==='Your interests (1)'");
    await fits();
    await call('Page.navigate',{url:origin+'/settings#interests'});
    await waitFor("document.querySelector('.interest-picker input[value=lighting]')?.checked && scrollY>0 && document.querySelector('#interests input').getBoundingClientRect().bottom<innerHeight");
    await call('Page.navigate',{url:origin+'/posts/lamp-review'});
    await waitFor("document.querySelector('.reader-lead .score-ring[data-band=high]')?.textContent==='9 out of 10' && !!document.querySelector('a.reader-subject') && [...document.querySelectorAll('.comment-actions button')].some(button=>button.textContent==='Report')");
    await press('Report');
    await waitFor("!!document.querySelector('dialog[open] input[name=report-reason]')");
    await fits();
    await evaluate("document.querySelector('dialog[open] input[value=abuse]').click()");
    await waitFor("[...document.querySelectorAll('button')].some(button=>button.textContent==='Send report' && !button.disabled)");
    await press('Send report');
    await waitFor("!document.querySelector('dialog[open]') && document.querySelector('.comment-actions').textContent.includes('Reported. Thank you.')");
    await evaluate("document.querySelector('a.reader-subject').click()");
    await waitFor("location.pathname==='/subjects/storm-lamp' && document.querySelector('.subject-score .score-ring')?.textContent==='9 out of 10' && document.querySelector('.subject-score').textContent.includes('Bright') && document.querySelectorAll('.subject-group .story-card').length===2 && document.title.startsWith('Storm Lamp')");
    await fits();
    await become(boss,'/dashboard?tab=comments');
    await waitFor("document.querySelector('.comment-reports')?.textContent.includes('Rude words') && document.querySelector('.workspace-nav').textContent.includes('Comments (1)')");
    await fits();
    await press('Keep comment');
    await waitFor("!document.querySelector('.comment-reports') && !document.querySelector('.workspace-nav').textContent.includes('Comments (1)')");
    await become(boss,'/dashboard?tab=site');
    await waitFor("!!document.querySelector('textarea[name=terms]')");
    await press('Start from a draft');
    await waitFor("document.querySelector('textarea[name=terms]').value.includes('[YOUR NAME]')");
    await press('Save pages');
    await waitFor("document.querySelector('.policy-pages [role=alert]')?.textContent.includes('Replace [START DATE]')");
    await fill('textarea[name=terms]','Be kind.\n\n## Rules\nNo adverts.');
    await press('Save pages');
    await waitFor("!!document.querySelector('footer a[href=\"/terms\"]')");
    await fits();
    await evaluate("document.querySelector('footer a[href=\"/terms\"]').click()");
    await waitFor("location.pathname==='/terms' && document.querySelector('main h2')?.textContent==='Rules'");
    await request('/api/site/policies',boss,'PUT',{privacy:'',terms:''});
    for (const item of [lamp,care,...crowd]) await request('/api/post/deletepost/'+item._id+'/'+boss.user.id,boss,'DELETE');
    console.log('Passed interests, subject pages, comment reports and policy pages on screen.');
    console.log('Passed the on-screen review flow for the writer and the owner.');
    console.log('Passed editor image reuse, credit and alt text, keyboard dismissal and media permissions.');
    console.log('Passed profile updates, local scheduling, archiving, custom URL, SEO and revision restoration.');
    console.log('Passed private browser edits, reload and publication.');
    console.log('Passed Chrome metadata, progress, save, reading list, duplication and workspace filters.');
  });
  // Mix legacy and explicitly unfeatured articles with identical release dates.
  const tied = new Date('2024-01-01');
  const items = Array.from({length:14},(_,i)=>({
    title:'Journal '+i,slug:'journal-'+i,category:'journals',content:'<p>Entry</p>',
    createdAt:tied,updatedAt:tied,userId:author.user.id,
    ...(i%2 ? {status:'published',publishedAt:tied,featured:false}:{}),
    ...(i===0 ? {featured:true}:{}),
    ...(i===1 ? {featured:true,status:'draft'}:{})
  }));
  await Post.collection.insertMany(items);
  const home = await request('/');
  assert.deepEqual(JSON.parse(home.match(/id="site-menu">(.*?)<\/script>/s)[1]),await request('/api/post/menu'));
  const seeded = JSON.parse(home.match(/id="initial-home">(.*?)<\/script>/s)[1]);
  assert.deepEqual(seeded.map(post=>post._id),(await request('/api/post/cards?limit=30&featured=first')).posts.map(post=>post._id));
  assert.ok(seeded[0].excerpt!==undefined && seeded[1].excerpt===undefined && !seeded.some(post=>post.title==='Journal 1' || post.userId || post.content));
  assert.ok(home.indexOf('/posts/journal-0')>=0 && home.indexOf('/posts/journal-0')<home.indexOf('/posts/road'));
  assert.equal((await request('/api/post/cards?featured=first')).posts[0].slug,'journal-0');
  for (const sort of ['asc','desc']) {
    const path = '/api/post/cards?category=journals&sort='+sort;
    const expected = (await request(path+'&limit=30')).posts.map(row=>row.slug);
    assert.equal(expected.length,13);
    const batch = (await request(path+'&limit=4')).posts;
    const cursor = tied.getTime()+'-'+batch.at(-1)._id;
    const rest = (await request(path+'&after='+cursor)).posts;
    assert.deepEqual([...batch,...rest].map(row=>row.slug),expected);
    await request(path+'&after='+cursor+'&startIndex=1',null,'GET',null,400);
  }
  await request('/api/post/cards?after=invalid',null,'GET',null,400);
  console.log('Passed home lead, tied dates, legacy cursors and both sort directions.');
  if (process.argv.includes('--plans')) {
    const content = '<p>'+'story '.repeat(3000)+'</p>';
    await Post.insertMany(Array.from({length:600},(_,i)=>({
      title:'Story '+i,slug:'story-'+i,content,userId:author.user.id,
      status:i%10 ? 'published':'draft',category:'travel',
      publishedAt:i%12 ? new Date(Date.now()-i*60000) : undefined
    })));
    const border = (await request('/api/post/cards?startIndex=399&limit=1')).posts[0];
    const cursor = Date.parse(border.publishedAt || border.createdAt)+'-'+border._id;
    const plans = {
      featured:Post.aggregate([...featuredPage(publishedArticles,-1,0,30),{$project:{title:1}}]),
      deepOffset:Post.aggregate([...releasePage(publishedArticles,-1,400,10),{$project:{title:1}}]),
      deepCursor:Post.aggregate([...releasePage(publishedArticles,-1,0,10,cursor),{$project:{title:1}}]),
      optimized:Post.aggregate([...releasePage(publishedArticles,-1,0,10),{$project:{title:1,content:1}}]),
      latest:Post.aggregate([{$match:publishedArticles},{$addFields:{date:{$ifNull:['$publishedAt','$createdAt']}}},
        {$sort:{date:-1,_id:-1}},{$limit:10},{$project:{title:1,content:1}}]),
      text:Post.find({...publishedArticles,content:/absent/i}),
      comments:Comment.find({postId:story._id}).sort({createdAt:-1,_id:-1}).limit(16),
      workspace:Post.find({userId:author.user.id}).sort({updatedAt:-1,_id:-1}).limit(9)
    };
    assert.deepEqual(await Post.aggregate(plans.deepCursor.pipeline()),await Post.aggregate(plans.deepOffset.pipeline()));
    for (const sort of [-1,1]) {
      const expected = await Post.aggregate([{$match:publishedArticles},{$addFields:{date:{$ifNull:['$publishedAt','$createdAt']}}},
        {$sort:{date:sort,_id:sort}},{$skip:6},{$limit:19},{$project:{title:1}}]);
      const actual = await Post.aggregate([...releasePage(publishedArticles,sort,6,19),{$project:{title:1}}]);
      assert.deepEqual(actual,expected);
    }
    for (const [name,query] of Object.entries(plans)) {
      const plan = await query.explain('executionStats');
      const cursor = plan.stages?.[0]?.$cursor || plan;
      const stats = cursor.executionStats;
      const counters = stages => (stages||[]).flatMap(stage=>stage.$cursor ?
        [stage.$cursor.executionStats.totalDocsExamined] : stage.$unionWith ? counters(stage.$unionWith.pipeline) : []);
      const branches = plan.stages ? counters(plan.stages) : [stats.totalDocsExamined];
      console.log(name, {examined:branches.reduce((a,b)=>a+b,0),branches,
        sort:Boolean(plan.stages?.some(stage=>stage.$sort) || JSON.stringify(cursor.queryPlanner.winningPlan).includes('"SORT"'))});
    }
  }
} finally {
  await new Promise(resolve=>server.close(resolve));
  if (process.argv.includes('--cleanup')) {
    assert.equal(mongoose.connection.name,db);
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
}
