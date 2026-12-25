import T from 'prop-types';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { getDownloadURL } from 'firebase/storage';
import { startImageUpload } from '@/lib/uploadImage';
import ReactQuill from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';
import { createPost, updatePost, fetchPost } from '@/actions/postActions';
import { articleFormat, formatName, formats } from '@/lib/formats';
import { topics, topicName } from '@/lib/topics';
import { boxHandler } from '@/lib/editorBoxes';
import ReviewFields from './ReviewFields';
import MediaLibrary from './MediaLibrary';
import ArticleCover from './ArticleCover';
import DraftPreview from './DraftPreview';
import { Button } from './ui/button';

const editorModules = { table:true, toolbar:{ container:[
  [{ header: [2, 3, false] }], ['bold', 'italic', 'underline'], ['blockquote', 'code-block'],
  [{ list: 'ordered' }, { list: 'bullet' }, { list: 'check' }], [{ box:'note' }, { box:'spoiler' }], ['link', 'clean']
], handlers:{ box:boxHandler } } };
const boxLabels = { note:'Note', spoiler:'Spoiler' };

function editableCopy(draft) {
  const copy = { ...draft };
  delete copy.previousRevision;
  delete copy.olderRevisions;
  return copy;
}

function editorDraft(post) {
  const {workingCopy,...article} = post;
  const live = !post.status || post.status === 'published';
  const releaseTime = post.status === 'scheduled' ? localTime(post.publishedAt) : '';
  if (!workingCopy) return {...article,live,releaseTime,status:post.status || 'published'};
  const {_id:workingVersion,savedAt,...changes} = workingCopy;
  return {...article,...changes,live,releaseTime,workingVersion,savedAt,status:'working'};
}

function localTime(value) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0,16);
}

export default function ArticleEditor({ id, source }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector(state => state.user.currentUser);
  const mounted = useRef(true);
  const [draft, setDraft] = useState(id || source ? null : { title: '', content: '', category:'uncategorized', format:'article', status:'draft' });
  const [dirty, setDirty] = useState(false);
  const { state } = useLocation();
  const [notice, setNotice] = useState(state?.saved || '');
  const cacheKey = 'scribeway:draft:' + user._id + ':' + (id || (source ? 'copy:' + source : 'new'));
  const [recovery, setRecovery] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(cacheKey)); } catch { return null; }
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(null);
  const [file, setFile] = useState(null);
  const uploadTask = useRef(null);
  const editor = useRef(null);
  const insertion = useRef(null);
  const coverInput = useRef(null);
  useEffect(() => {
    let active = true; mounted.current = true;
    if (id || source) dispatch(fetchPost(id || source)).unwrap().then(post => {
      if (!active) return;
      if (!post) setError('Article unavailable.');
      else if (source) {
        const { content, category, format, subject, checked, review, tags, description, image, imageAlt, imageCredit } = post;
        setDraft({ title:'Copy of ' + post.title, status:'draft', content, category, format, subject, checked, review, tags,
          description, image, imageAlt, imageCredit });
        setNotice('Review the headline and shared images before saving this copy.');
      }
      else setDraft(editorDraft(post));
    }).catch(reason => { if (active) setError(String(reason)); });
    return () => { active = false; mounted.current = false; uploadTask.current?.cancel(); };
  }, [id, source, dispatch]);
  const ready = Boolean(draft);
  useEffect(() => {
    const body = editor.current?.getEditor().root;
    if (body) { body.setAttribute('role','textbox'); body.setAttribute('aria-label','Article body'); body.setAttribute('aria-multiline','true'); }
    const toolbar = editor.current?.getEditor().getModule('toolbar')?.container;
    toolbar?.querySelectorAll('button').forEach(button => {
      const format = Array.from(button.classList).find(name => name.startsWith('ql-'))?.slice(3);
      if (format === 'box') { button.textContent = boxLabels[button.value]; button.setAttribute('aria-label',boxLabels[button.value] + ' box'); }
      const labels = { 'code-block': 'Code block', blockquote:'Block quotation', bold: 'Bold', italic: 'Italic', underline: 'Underline', link: 'Insert link', clean: 'Clear formatting', list: { ordered:'Numbered list', bullet:'Bulleted list', check:'Checklist' }[button.value] };
      if (labels[format]) button.setAttribute('aria-label', labels[format]);
    });
  }, [ready]);
  useEffect(() => {
    if (!dirty || !draft) return;
    const warn = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    try {
      const copy = editableCopy(draft);
      sessionStorage.setItem(cacheKey, JSON.stringify(copy));
    } catch { setNotice('Tab recovery is unavailable. Save your work before leaving.'); }
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty,draft,cacheKey]);
  const change = (key, value) => {
    setDirty(true); setNotice(''); setDraft(previous => ({ ...previous, [key]:value }));
  };
  function discardRecovery() {
    try { sessionStorage.removeItem(cacheKey); } catch { /* Tab storage may be disabled. */ }
    setRecovery(null);
  }
  const [inlineAlt,setInlineAlt] = useState('');
  function editTable(event) {
    const operation = event.target.value;
    event.target.value = '';
    if (!operation) return;
    const quill = editor.current.getEditor();
    quill.focus({preventScroll:true});
    const table = quill.getModule('table');
    const [active] = table.getTable();
    if (operation === 'insertTable') {
      if (active) { setError('Place the cursor outside the current table to insert another.'); return; }
      table.insertTable(3, 2);
    } else {
      if (!active) { setError('Place the cursor in a table cell first.'); return; }
      table[operation]();
    }
    setError('');
  }
  function embedImage(src,alt,index) {
    const quill = editor.current.getEditor();
    const end = quill.getLength()-1;
    const position = Math.min(index ?? end,end);
    quill.insertEmbed(position,'image',src,'user');
    if (alt.trim()) quill.formatText(position,1,'alt',alt.trim(),'user');
    quill.setSelection(position+1,0,'silent');
    insertion.current = position+1;
    setInlineAlt('');
  }
  function chooseMedia(kind,{src='',alt='',credit=''} = {}) {
    setError('');
    if (kind === 'body') {
      embedImage(src,alt,insertion.current);
      setNotice('Image inserted. Review its description and add a credit if needed.');
      return;
    }
    coverInput.current.value = '';
    setFile(null);
    setDirty(true);
    setNotice(src ? 'Cover selected. Save to apply it.' : 'Cover removed. Save to apply it.');
    setDraft(previous=>({...previous,image:src,imageAlt:alt,imageCredit:credit}));
  }
  async function insertImage(event) {
    const input = event.currentTarget;
    const image = input.files[0];
    input.value = '';
    if (!image) return;
    const quill = editor.current.getEditor();
    const index = quill.getSelection()?.index ?? insertion.current ?? quill.getLength()-1;
    setProgress(0); setError('');
    try {
      const {task} = await startImageUpload(image,'covers',user);
      if (!mounted.current) { task.cancel(); return; }
      uploadTask.current = task;
      await task;
      const url = await getDownloadURL(task.snapshot.ref);
      if (!mounted.current) return;
      embedImage(url,inlineAlt,index);
    } catch(err) { setError(err.message || 'Article image upload failed.'); }
    finally { if (mounted.current) setProgress(null); }
  }
  async function upload() {
    if (!file) return;
    setProgress(0);
    setError('');
    try {
      const { task } = await startImageUpload(file, 'covers', user);
      if (!mounted.current) { task.cancel(); return; }
      uploadTask.current = task;
      task.on('state_changed', item => setProgress(Math.round(100 * item.bytesTransferred / item.totalBytes)));
      await task;
      change('image', await getDownloadURL(task.snapshot.ref));
      setFile(null);
    } catch (err) { setError(err.message || 'Cover upload failed.'); }
    finally { setProgress(null); }
  }
  async function discardWorkingCopy() {
    if (!window.confirm('Discard private edits and reload the live article?')) return;
    setSaving(true); setError('');
    try {
      const formData = {intent:'discardWorkingCopy',updatedAt:draft.updatedAt,workingVersion:draft.workingVersion};
      const post = await dispatch(updatePost({postId:id,userId:user._id,formData})).unwrap();
      discardRecovery(); setDirty(false); setDraft(editorDraft(post));
      setNotice('Private edits discarded. The live article is unchanged.');
    } catch (reason) { setError(String(reason)); }
    finally { setSaving(false); }
  }
  async function save(event) {
    event.preventDefault();
    if (!draft.title.trim() || (!editor.current?.getEditor().getText().trim() && !draft.content.includes('<img'))) {
      setError('Enter a headline and article body before saving.'); return;
    }
    setSaving(true); setError('');
    try {
      const payload = editableCopy(draft);
      if (draft.status === 'working') payload.intent = 'saveWorkingCopy';
      if (draft.status === 'scheduled') {
        const release = new Date(draft.releaseTime);
        if (!(release > new Date()) || localTime(release) !== draft.releaseTime)
          throw new Error('Choose a valid future time in your time zone.');
        payload.publishedAt = release.toISOString();
      }
      const post = await dispatch(id ? updatePost({ postId:id, userId:user._id, formData:payload }) : createPost(payload)).unwrap();
      if (post.workingCopy) {
        discardRecovery(); setDirty(false); setDraft(editorDraft(post));
        setNotice('Private edits saved. Readers still see the live article.');
        return;
      }
      const saved = post.status === 'scheduled' ? 'Publication scheduled.' :
        post.status === 'archived' ? 'Article archived.' : 'Draft saved.';
      discardRecovery(); setDirty(false); setDraft(editorDraft(post)); setNotice(saved);
      if (post.status === 'published') navigate('/posts/' + post.slug);
      else if (!id) navigate('/update-post/' + post._id, { replace:true, state:{ saved } });
    } catch (reason) { setError(reason.message || String(reason)); }
    finally { setSaving(false); }
  }
  return <main id="main-content" tabIndex={-1} className="utility-page editor-page"><Link className="back-link" to="/dashboard?tab=posts">← Articles</Link>
    <h1>{id ? 'Edit article' : 'New article'}</h1>
    {notice && <p role="status" className="field-success">{notice}</p>}
    {recovery && draft && <aside className="notice">This tab has unsaved work. {(recovery.updatedAt !== draft.updatedAt || recovery.workingVersion !== draft.workingVersion) && 'The server copy has changed.'}
      <button type="button" className="text-action" onClick={() => {
        setDraft(previous => ({ ...previous, ...recovery, updatedAt:previous.updatedAt, workingVersion:previous.workingVersion,
          savedAt:previous.savedAt, live:previous.live,
          status:!previous.live && recovery.status === 'working' ? previous.status : recovery.status })); setDirty(true); setRecovery(null);
      }}>Recover work</button> <button type="button" onClick={discardRecovery}>Discard copy</button></aside>}
    {!draft ? <p role="status">{error || 'Loading article…'}</p> :
    <form onSubmit={save} className="editor-grid"><fieldset className="editor-writing" disabled={saving || Boolean(recovery)}>
      <fieldset className="choice-group format-picker">
        <legend>Format</legend>
        <div className="choice-row">{formats.map(format => <label className="choice" key={format}>
          <input type="radio" name="format" value={format} checked={articleFormat(draft.format) === format} onChange={() => change('format',format)}/>
          <span><span className="swatch" data-format={format} aria-hidden="true"/>{formatName(format)}</span>
        </label>)}</div>
      </fieldset>
      <label>Headline<input className="headline-input" required value={draft.title} onChange={e=>change('title',e.target.value)}/></label>
      {!id && <label>Article URL (optional)
        <input name="customSlug" placeholder="my-story" value={draft.customSlug || ''} maxLength={100}
          pattern="[a-z0-9]+(-[a-z0-9]+)*" title="Use lowercase letters, numbers and single hyphens"
          onChange={event=>change('customSlug',event.target.value)}/>
        <small className="break-all">/posts/{draft.customSlug || 'generated-from-headline'} - fixed after first save</small>
      </label>}
      <label>Summary<textarea rows={2} maxLength={400} value={draft.description || ''} onChange={e=>change('description',e.target.value)} /></label>
      {['review','guide','tutorial'].includes(draft.format) && <label>Subject (optional)
        <input name="subject" maxLength={100} placeholder="The game, product or tool this is about"
          value={draft.subject || ''} onChange={event=>change('subject',event.target.value)}/>
        <small>Posts with the same subject link to each other.</small>
      </label>}
      {['guide','tutorial'].includes(draft.format) && <label>Checked against (optional)
        <input name="checked" maxLength={160} placeholder="patch 1.2 on 20 December 2026"
          value={draft.checked || ''} onChange={event=>change('checked',event.target.value)}/>
      </label>}
      {draft.format === 'review' && <ReviewFields value={draft.review} onChange={review=>change('review',review)}/>}
      <details className="editor-seo">
        <summary>Search and sharing</summary>
        <label>Page title<input maxLength={80} placeholder={draft.title || 'Use headline'}
          value={draft.seoTitle || ''} onChange={event=>change('seoTitle',event.target.value)}/></label>
        <label>Meta description<textarea rows={3} maxLength={200}
          placeholder={draft.description || 'Use the opening text'}
          value={draft.seoDescription || ''} onChange={event=>change('seoDescription',event.target.value)}/></label>
        <small>Leave blank to use the headline and summary. These settings also apply to social previews.</small>
      </details>
      <DraftPreview draft={draft}/>
      <h2>Article body</h2><ReactQuill readOnly={saving || Boolean(recovery)} ref={editor} modules={editorModules} theme="snow" value={draft.content}
        onChangeSelection={range=>{if (range) insertion.current = range.index;}}
        onChange={(html, _delta, source) => { if (source === 'user') change('content', html); }}/>
      <small>For a checklist item, put a bold name first and the hint after it. Spoiler lines stay hidden until opened. End the first one with a colon to name the box.</small>
      <label>Table actions<select name="table-action" defaultValue="" onChange={editTable}>
        <option value="">Choose a table action</option>
        <option value="insertTable">Insert a table (3 rows, 2 columns)</option>
        <option value="insertRowBelow">Add row below</option>
        <option value="insertColumnRight">Add column to the right</option>
        <option value="deleteRow">Remove current row</option>
        <option value="deleteColumn">Remove current column</option>
        <option value="deleteTable">Remove table</option>
      </select></label>
      <label>Image description<input maxLength={300} value={inlineAlt} onChange={e=>setInlineAlt(e.target.value)}/></label>
      <label>Insert image in article<input type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" disabled={progress!==null} onChange={insertImage}/></label>
      </fieldset>
      <fieldset disabled={saving || Boolean(recovery)} className="editor-details form-stack"><h2>Publication details</h2>
      <label>Section<input list="section-suggestions" maxLength={50} value={draft.category} onChange={e=>change('category',e.target.value)}/></label>
      <datalist id="section-suggestions">{topics.map(topic=><option key={topic} value={topic}>{topicName(topic)}</option>)}</datalist>
      <label>Series name (optional)
        <input name="seriesName" maxLength={80} value={draft.series?.name || ''}
          onChange={event=>change('series',event.target.value ? {...draft.series,name:event.target.value} : null)}/>
      </label>
      {draft.series && <label>Part number
        <input name="seriesPart" type="number" min={1} max={9999} required value={draft.series.part ?? ''}
          onChange={event=>change('series',{...draft.series,part:event.target.value ? Number(event.target.value) : null})}/>
        <small>Use the same series name for each part. Each number belongs to one article by this author.</small>
      </label>}
      <label>Tags (comma-separated)<input maxLength={327} value={(draft.tags || []).join(',')} onChange={e=>change('tags',e.target.value.split(','))}/></label>
      <MediaLibrary onChoose={chooseMedia} disabled={saving || progress !== null}/>
      <label>Cover image<input ref={coverInput} type="file" accept="image/*" disabled={saving || progress !== null} onChange={e=>setFile(e.target.files[0])}/></label>
      {draft.image && <><ArticleCover post={draft} className="cover-thumb" fallback />
        <button type="button" className="text-action" disabled={progress !== null} onClick={()=>chooseMedia('cover')}>Remove cover</button></>}
      <Button type="button" variant="outline" disabled={!file || progress !== null || saving} onClick={upload}>{progress === null ? 'Upload cover' : 'Uploading '+progress+'%'}</Button>
      <label>Cover description<input value={draft.imageAlt || ''} maxLength={300} onChange={e=>change('imageAlt',e.target.value)}/></label>
      <label>Cover credit<input value={draft.imageCredit || ''} maxLength={200} onChange={e=>change('imageCredit',e.target.value)}/></label>
      {user.isAdmin && <label className="feature-control"><input type="checkbox" checked={Boolean(draft.featured)} onChange={e=>change('featured',e.target.checked)}/> Feature on homepage</label>}
      {draft.previousRevision && <label>Published history
        <select value="" onChange={event => {
        const revision = [draft.previousRevision, ...(draft.olderRevisions || [])][event.target.value];
        if (!revision || (dirty && !window.confirm('Replace unsaved changes with this version?'))) return;
        setDraft(previous => ({ ...previous, title:revision.title, content:revision.content,
          category:revision.category, format:articleFormat(revision.format), subject:revision.subject || null, checked:revision.checked || null, review:revision.review || null, series:revision.series || null, tags:revision.tags || [], image:revision.image || '', imageAlt:revision.imageAlt || '', imageCredit:revision.imageCredit || '',
          seoTitle:revision.seoTitle || '', seoDescription:revision.seoDescription || '',
          description:revision.description || '', featured:Boolean(revision.featured) }));
        setDirty(true); setNotice('Previous published copy loaded. Preview and save to apply it.');
      }}>
          <option value="">Load a version to preview</option>
          {[draft.previousRevision, ...(draft.olderRevisions || [])].map((item,index) =>
            <option key={index} value={index}>{new Date(item.updatedAt).toLocaleString()} - {item.title}</option>)}
        </select></label>}
      {draft.workingVersion && <aside className="notice">
        Private edits saved {new Date(draft.savedAt).toLocaleString()}. Choose Published to make them public.
        <button type="button" className="text-action" disabled={progress !== null} onClick={discardWorkingCopy}>Discard private edits</button>
      </aside>}
      <label>Visibility<select name="visibility" value={draft.status} onChange={e=>change('status',e.target.value)}>{draft.live && <option value="working">Private edits (keep live)</option>}<option value="draft">Private draft</option><option value="scheduled">Scheduled</option><option value="archived">Archived (private)</option><option value="published">Published · comments open</option></select></label>
      {draft.live && ['draft','archived'].includes(draft.status) &&
        <small>Saving removes this article from public view. Choose Private edits to keep it live.</small>}
      {draft.status === 'scheduled' && <label>Publish at ({Intl.DateTimeFormat().resolvedOptions().timeZone})
        <input type="datetime-local" required value={draft.releaseTime || ''} onChange={event=>change('releaseTime',event.target.value)}/>
        <small>Saving hides this article until the selected time.</small>
      </label>}
      {error && <p role="alert" className="field-error">{error}</p>}
      <Button disabled={saving || progress !== null}>{saving ? 'Saving…' : ({working:'Save private edits',draft:'Save private draft', scheduled:'Schedule publication', archived:'Save to archive', published:'Save and publish'})[draft.status]}</Button></fieldset></form>}
  </main>;
}

ArticleEditor.propTypes = { id: T.string, source: T.string };
