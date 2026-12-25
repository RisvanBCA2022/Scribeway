// Integration checks on an explicit isolated loopback port. Never uses MONGO_URL.
// With --cleanup, drop only this invocation's freshly generated smoke database.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import mongoose from 'mongoose';
import { app } from '../backend/index.js';
import User from '../backend/models/userModel.js';
import Comment from '../backend/models/commentModel.js';
import Post from '../backend/models/postModel.js';
import { issueSession } from '../backend/utils/session.js';
import { featuredPage, releasePage } from '../backend/controllers/discovery.js';
import { publishedArticles } from '../backend/utils/publication.js';
import { loadSite, ownerEmail, Site } from '../backend/utils/site.js';
import { withChrome } from './search-browser.mjs';

const port = Number(process.argv[2]);
assert.ok(Number.isInteger(port) && port > 0 && port < 65536, 'Pass an isolated local MongoDB port');
process.env.JWT_SECRET = randomUUID();
const db = 'scribeway_smoke_features_' + randomUUID().replaceAll('-','');
await mongoose.connect('mongodb://127.0.0.1:' + port + '/' + db, {serverSelectionTimeoutMS:4000});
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
    ...(actor && {cookie:actor.cookie}), 'Content-Type':'application/json'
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
    assert.equal(await evaluate("document.querySelector('.editor-details select').value"),'draft');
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
    await evaluate("document.querySelectorAll('.workspace .filter-chip')[4].click()");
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
    await waitFor("document.querySelectorAll('.editor-details select').length===2");
    await fill('.editor-details select','0');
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
