import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';

export async function withChrome(check) {
  const profile = await mkdtemp(join(tmpdir(),'scribeway-filter-'));
  const binary = process.env.CHROME_BIN || (process.platform==='win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : 'google-chrome');
  const chrome = spawn(binary,['--headless=new','--disable-extensions','--disable-background-networking','--user-data-dir='+profile,'--remote-debugging-port=0','about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
  let socket;
  const stop = setTimeout(()=>chrome.kill(),60000);
  try {
    const endpoint = await new Promise((resolve,reject)=>{
      chrome.once('error',reject);
      chrome.once('exit',()=>reject(Error('Chrome stopped before opening a tab')));
      chrome.stderr.on('data',chunk=>{
        const url = chunk.toString().match(/DevTools listening on (ws:\/\/\S+)/);
        if(url) resolve(new URL(url[1]).host);
      });
    });
    const tabs = await (await fetch('http://'+endpoint+'/json/list')).json();
    socket = new WebSocket(tabs.find(tab=>tab.type==='page').webSocketDebuggerUrl);
    await once(socket,'open');
    let sequence=0;
    const pending=new Map();
    const failures = [];
    socket.onmessage=event=>{
      const msg=JSON.parse(event.data);
      if (msg.method==='Runtime.exceptionThrown') failures.push(msg.params.exceptionDetails.exception?.description?.slice(0,600) || msg.params.exceptionDetails.text);
      if (msg.method==='Network.responseReceived') {
        const {status,url} = msg.params.response;
        if (status >= 500 && url.startsWith('http://127.0.0.1:'))
          failures.push(status+' '+new URL(url).pathname);
      }
      pending.get(msg.id)?.(msg);
      pending.delete(msg.id);
    };
    socket.onclose=()=>{ for(const resolve of pending.values()) resolve({error:{message:'Chrome closed'}}); };
    async function call(method,params={}) {
      const id=++sequence;
      const response=new Promise(resolve=>pending.set(id,resolve));
      socket.send(JSON.stringify({id,method,params}));
      const result=await response;
      if(result.error) throw Error(result.error.message);
      return result.result;
    }
    async function evaluate(expression) {
      const data=await call('Runtime.evaluate',{expression,returnByValue:true});
      if(data.exceptionDetails) throw Error(data.exceptionDetails.exception?.description || expression);
      return data.result.value;
    }
    async function waitFor(expression) {
      for(let attempt=0;attempt<150;attempt++) {
        if(await evaluate(expression)) return;
        await delay(75);
      }
      const state = await evaluate("location.pathname+' '+document.readyState+' '+document.documentElement.className");
      throw Error('Timed out checking '+expression+' at '+state+' '+failures.join(', '));
    }
    await call('Runtime.enable');
    await call('Network.enable');
    // Keep browser fixtures independent of external fonts, avatars and storage.
    await call('Network.setBlockedURLs',{urls:['https://*']});
    await check({call,evaluate,waitFor});
    assert.deepEqual(failures,[],'Chrome reported exceptions or server errors: '+failures.join(', '));
  } finally {
    clearTimeout(stop); socket?.close(); chrome.kill();
  }
}

export async function checkBrowser(origin, fixture) {
  await withChrome(async ({call,evaluate,waitFor})=>{
    await call('Emulation.setDeviceMetricsOverride',{width:375,height:812,deviceScaleFactor:1,mobile:false});
    await call('Page.navigate',{url:origin+'/robots.txt'});
    await waitFor("location.pathname==='/robots.txt'");
    const retired = JSON.stringify({user:JSON.stringify({currentUser:{_id:'1',username:'saved-in-2024'}}),_persist:JSON.stringify({version:1,rehydrated:true})});
    await evaluate('localStorage.setItem("persist:root",'+JSON.stringify(retired)+')');
    await call('Page.navigate',{url:origin+'/'});
    await waitFor("!!document.querySelector('.publication-home h1') && !!document.querySelector('.mast-sign-in')");
    console.log('Passed loading with a retired saved session.');
    await call('Page.navigate',{url:origin+'/search'});
    await waitFor("document.querySelectorAll('.story-card').length===9");
    await evaluate("document.querySelector('.pagination-row button').click()");
    await waitFor("document.querySelectorAll('.story-card').length===13");
    for(const [category,count] of [['nodejs',1],['javascript',6],['reactjs',6],['nodejs',1],['development',9]]) {
      await evaluate("document.querySelector('details').open=true; var select=document.querySelector('[name=category]');select.value="+JSON.stringify(category)+";select.dispatchEvent(new Event('change',{bubbles:true}))");
      await waitFor("location.search==="+JSON.stringify('?category='+category)+" && document.querySelector('h1').textContent!=='Browse stories' && document.querySelectorAll('.story-card').length==="+count+" && !document.querySelector('.notice')");
      assert.equal(await evaluate("document.querySelectorAll('.search-tools').length"),1);
      assert.equal(await evaluate("document.querySelectorAll('.results-grid').length"),1);
    }
    await evaluate('history.back()');
    await waitFor("location.search==='?category=nodejs' && document.querySelectorAll('.story-card').length===1");
    await evaluate("document.querySelector('.discovery-status a').click()");
    await waitFor("!location.search && document.querySelectorAll('.story-card').length===9");
    assert.equal(await evaluate("document.querySelectorAll('.search-tools').length"),1);
    assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);
    await call('Network.enable');
    await call('Network.setCookie',{name:'access_token',value:fixture.cookie.slice('access_token='.length),url:origin,httpOnly:true});
    const account = { _id:fixture.ownerId,username:'Fixture editor',email:fixture.ownerEmail,isAdmin:false,role:'creator' };
    await evaluate('localStorage.setItem("persist:root",'+JSON.stringify(JSON.stringify({user:JSON.stringify({currentUser:account}),_persist:JSON.stringify({version:2,rehydrated:true})}))+')');
    await call('Page.navigate',{url:origin+'/create-post'});
    await waitFor("!!document.querySelector('.ql-editor')");
    await evaluate("var field=document.querySelector('.headline-input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,'Browser writing test');field.dispatchEvent(new Event('input',{bubbles:true}));var body=document.querySelector('.ql-editor');body.focus();document.execCommand('insertText',false,'Draft body from the release test.')");
    await waitFor("sessionStorage.getItem("+JSON.stringify('scribeway:draft:'+fixture.ownerId+':new')+")?.includes('Browser writing test')");
    await evaluate("var clip = new DataTransfer();clip.setData('text/html','<p>Test procedure</p><ul><li>Run the sample</li></ul><pre>console.log(42)</pre>');body.dispatchEvent(new ClipboardEvent('paste',{clipboardData:clip,bubbles:true,cancelable:true}))");
    await waitFor("document.querySelector('.ql-editor').textContent.includes('console.log(42)')");
    await evaluate("var editorBody=document.querySelector('.ql-editor');editorBody.focus();var first=editorBody.querySelector('p');var cursor=document.createRange();cursor.selectNodeContents(first);cursor.collapse(true);getSelection().removeAllRanges();getSelection().addRange(cursor)");
    await evaluate("var tableActions=document.querySelector('select[name=table-action]');tableActions.value='insertTable';tableActions.dispatchEvent(new Event('change',{bubbles:true}))");
    await waitFor("document.querySelectorAll('.ql-editor td').length===6");
    await evaluate("var firstCell=document.querySelector('.ql-editor td');var cellRange=document.createRange();cellRange.selectNodeContents(firstCell);cellRange.collapse(true);getSelection().removeAllRanges();getSelection().addRange(cellRange);document.execCommand('insertText',false,'Frame rate')");
    await waitFor("document.querySelector('.ql-editor td').textContent.includes('Frame rate')");
    // Navigate within the SPA to exercise recovery without dismissing a browser unload prompt.
    await evaluate("document.querySelector('.back-link').click()");
    await waitFor("location.pathname==='/dashboard' && !!document.querySelector('.workspace-nav a.solid-action')");
    await evaluate("document.querySelector('a[href=\"/create-post\"]').click()");
    await waitFor("document.querySelector('.notice')?.textContent.includes('Recover work')");
    await evaluate("document.querySelector('.notice button').click()");
    await waitFor("document.querySelector('.headline-input')?.value==='Browser writing test' && document.querySelector('.ql-editor')?.textContent.includes('Draft body')");
    await evaluate("document.querySelector('.preview-area button').click()");
    await waitFor("!!document.querySelector('iframe[sandbox]')");
    await evaluate("document.querySelector('.editor-grid').requestSubmit()");
    await waitFor("location.pathname.startsWith('/update-post/') && document.querySelector('.headline-input')?.value==='Browser writing test'");
    await call('Page.navigate',{url:await evaluate('location.href')});
    await waitFor("document.querySelector('.headline-input')?.value==='Browser writing test' && !!document.querySelector('.ql-editor')");
    await evaluate("var statusSelect=document.querySelector('.editor-details select:last-of-type');var options=document.querySelectorAll('select[name=visibility]');statusSelect=options[options.length-1];statusSelect.value='published';statusSelect.dispatchEvent(new Event('change',{bubbles:true}))");
    await waitFor("document.querySelector('.editor-details')?.textContent.includes('Save and publish')");
    await evaluate("document.querySelector('.editor-grid').requestSubmit()");
    await waitFor("location.pathname==='/posts/browser-writing-test' && !!document.querySelector('.reading-column')");
    await waitFor("document.querySelector('.post-content pre')?.textContent.includes('console.log(42)') && document.querySelector('.post-content ul li')?.textContent.includes('Run the sample') && !!document.querySelector('[data-copy-code]')");
    await waitFor("document.querySelectorAll('.post-content td').length===6 && document.querySelector('.post-content td').textContent.includes('Frame rate')");
    await waitFor("!!document.querySelector('.next-article [data-related-id] a')");
    assert.equal(await evaluate("Boolean(document.querySelector('.next-article').compareDocumentPosition(document.getElementById('discussion')) & Node.DOCUMENT_POSITION_FOLLOWING)"),true);
    for (const width of [375,768,1280]) {
      await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
      assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);
    }
    await evaluate("document.querySelector('.article-author a').click()");
    await waitFor("location.pathname.startsWith('/authors/') && document.querySelectorAll('.story-card').length===1");
    await call('Page.navigate',{url:origin+'/posts/browser-writing-test'});
    await waitFor("!!document.querySelector('.next-article [data-related-id] a')");
    const nextUrl = await evaluate("document.querySelector('.next-article [data-related-id] a').href");
    await evaluate("document.querySelector('.next-article [data-related-id] a').click()");
    await waitFor("location.href==="+JSON.stringify(nextUrl)+" && !!document.querySelector('.reader-lead h1')");
    console.log('Passed table authoring and next-article navigation.');
    console.log('Passed reader viewport and byline navigation checks.');
    console.log('Passed approved creator editor recovery, private preview, save-in-editor and publish navigation.');
    console.log('Passed mobile Chrome repeated category changes, load more, Back, clear and single-form assertions.');
  });
}
