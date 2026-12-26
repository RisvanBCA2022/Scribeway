import T from 'prop-types';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { startImageUpload } from '@/lib/uploadImage';
import ReactQuill from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';
import { createPost, updatePost, fetchPost } from '@/actions/postActions';
import { articleFormat, formatName, formats } from '@/lib/formats';
import { colorOfAddress, colorOfFile } from '@/lib/coverColor';
import { boxHandler } from '@/lib/editorBoxes';
import { imageAt, insertEntries, insertImages, insertVideo, replaceImage, updateImage } from '@/lib/editorMedia';
import { imageTypes, maxPickedMB } from '@/lib/shrinkImage';
import SectionField from './SectionField';
import ListFields from './ListFields';
import ReviewFields from './ReviewFields';
import MediaLibrary from './MediaLibrary';
import { ImageOptions, VideoLink } from './EditorMedia';
import ReviewDecision from './ReviewDecision';
import ArticleCover from './ArticleCover';
import DraftPreview from './DraftPreview';
import { Button } from './ui/button';
import Loading from '@/components/Loading';

const maxImages = 12;
const toolbarRows = [
  [{ header: [2, 3, false] }], ['bold', 'italic', 'underline'], ['blockquote', 'code-block'],
  [{ list: 'ordered' }, { list: 'bullet' }, { list: 'check' }], [{ box:'note' }, { box:'spoiler' }], ['link', 'image', 'video', 'clean']
];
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
  const waiting = post.status === 'pending' || Boolean(workingCopy?.submittedAt);
  if (!workingCopy) return {...article,live,releaseTime,waiting,status:post.status || 'published'};
  const {_id:workingVersion,savedAt,submittedAt,...changes} = workingCopy;
  return {...article,...changes,live,releaseTime,waiting,workingVersion,savedAt,status:submittedAt ? 'submitted' : 'working'};
}

function localTime(value) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0,16);
}

export default function ArticleEditor({ id, source }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector(state => state.user.currentUser);
  const reviewed = user.canPublish === false;
  const mounted = useRef(true);
  const [draft, setDraft] = useState(id || source ? null : { title: '', content: '', category:'uncategorized', format:'article', status:'draft' });
  // Access can change while the editor is open, so derive this without reloading the draft.
  const visibility = reviewed && draft?.status === 'published' ? (draft.live ? 'working' : 'pending') : draft?.status;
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
  const uploadTask = useRef(null);
  const editor = useRef(null);
  const insertion = useRef(null);
  const imageInput = useRef(null);
  const [asGallery,setAsGallery] = useState(true);
  const [adding,setAdding] = useState(false);
  const [picture,setPicture] = useState(null);
  const [pictureError,setPictureError] = useState('');
  const recoveryNotice = useRef(null);
  const [addingVideo,setAddingVideo] = useState(false);
  // The editor keeps its first options, so they reach the latest functions through this ref.
  const media = useRef({});
  const [editorModules] = useState(() => ({ table:true,
    toolbar:{ container:toolbarRows, handlers:{ box:boxHandler, image:() => media.current.image(), video:() => media.current.video() } },
    uploader:{ mimetypes:imageTypes, handler:(range,files) => media.current.add(files,range.index) } }));
  const coverInput = useRef(null);
  const approving = useRef(false);
  useEffect(() => {
    let active = true; mounted.current = true;
    if (id || source) dispatch(fetchPost(id || source)).unwrap().then(post => {
      if (!active) return;
      if (!post) setError('Article unavailable.');
      else if (source) {
        const { content, category, format, listOrder, subject, checked, review, tags, description, image, imageAlt, imageCredit, imageColor } = post;
        setDraft({ title:'Copy of ' + post.title, status:'draft', content, category, format, listOrder, subject, checked, review, tags,
          description, image, imageAlt, imageCredit, imageColor });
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
      const labels = { 'code-block': 'Code block', blockquote:'Block quotation', image:'Add images', video:'Add a video', bold: 'Bold', italic: 'Italic', underline: 'Underline', link: 'Insert link', clean: 'Clear formatting', list: { ordered:'Numbered list', bullet:'Bulleted list', check:'Checklist' }[button.value] };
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
  function putImages(images,index) {
    insertion.current = insertImages(editor.current.getEditor(),index,images,asGallery);
  }
  function chooseMedia(kind,{src='',alt='',credit=''} = {}) {
    setError('');
    if (kind === 'body') {
      try { putImages([{ src,alt }],insertion.current); setNotice('Image inserted. Review its description and add a credit if needed.'); }
      catch (reason) { setError(reason.message); }
      return;
    }
    setDirty(true);
    setNotice(src ? 'Cover selected. Save to apply it.' : 'Cover removed. Save to apply it.');
    setDraft(previous=>({...previous,image:src,imageAlt:alt,imageCredit:credit,imageColor:''}));
    // The colour can arrive a moment later. Drop it if the cover has changed again by then.
    if (src) colorOfAddress(src).then(imageColor => { if (imageColor && mounted.current) setDraft(previous=>previous.image === src ? {...previous,imageColor} : previous); });
  }
  async function addImages(files,index) {
    if (progress !== null || !files.length) return;
    const quill = editor.current.getEditor();
    const chosen = files.slice(0,maxImages);
    let position = index ?? insertion.current ?? quill.getLength()-1;
    // Follow the chosen place while the writer keeps typing.
    const follow = change => { position = change.transformPosition(position); };
    quill.on('text-change',follow);
    const added = [];
    let problem = files.length > maxImages ? 'Only the first ' + maxImages + ' images were added.' : '';
    setProgress(0); setAdding(true); setError(''); setNotice('');
    try {
      for (const [number,file] of chosen.entries()) {
        const task = await startImageUpload(file,'covers',user,value => setProgress(Math.round((number*100+value)/chosen.length)));
        if (!mounted.current) { task.cancel(); return; }
        uploadTask.current = task;
        added.push({ src:await task.done, alt:'' });
      }
    } catch(err) { problem = (chosen.length > 1 ? 'Image ' + (added.length+1) + ' of ' + chosen.length + ': ' : '') + (err.message || 'Article image upload failed.'); }
    finally { quill.off('text-change',follow); if (mounted.current) { setProgress(null); setAdding(false); } }
    if (!mounted.current) return;
    try {
      if (added.length) {
        putImages(added,position);
        if (added.length === 1) setPicture(imageAt(quill,Array.from(quill.root.querySelectorAll('img')).find(node => node.getAttribute('src') === added[0].src)));
        else setNotice(added.length + ' images added. Click each one to describe it.');
      }
    } catch (reason) { problem = reason.message; }
    if (problem) setError(problem);
  }
  async function replacePicture(file) {
    if (progress !== null) return;
    const quill = editor.current.getEditor(), old = picture.src;
    let position = picture.index;
    // The window can be closed during the upload, so follow the picture while the writer types.
    const follow = change => { position = change.transformPosition(position); };
    quill.on('text-change',follow);
    setProgress(0); setPictureError(''); setError(''); setNotice('');
    try {
      const task = await startImageUpload(file,'covers',user,setProgress);
      if (!mounted.current) { task.cancel(); return; }
      uploadTask.current = task;
      const src = await task.done;
      if (!mounted.current) return;
      quill.off('text-change',follow);
      replaceImage(quill,position,old,src);
      setPicture(open => open && imageAt(quill,quill.getLeaf(position+1)[0].domNode));
      setNotice('Image replaced. Describe the new one, then save the article.');
    } catch (reason) {
      const message = reason.message || 'Image upload failed.';
      setPictureError(message); setError(message);
    } finally { quill.off('text-change',follow); if (mounted.current) setProgress(null); }
  }
  useEffect(() => {
    media.current = {
      open(node) {
        // The article is locked until the writer decides about the unsaved copy.
        if (recovery) { recoveryNotice.current?.querySelector('button').focus(); return; }
        if (saving) return;
        setPictureError(''); setPicture(imageAt(editor.current.getEditor(),node));
      },
      add:addImages,
      video:() => setAddingVideo(true),
      image() {
        const selected = imageAt(editor.current.getEditor());
        if (selected) { setPictureError(''); setPicture(selected); } else imageInput.current.click();
      },
    };
  });
  useEffect(() => {
    const root = editor.current?.getEditor().root;
    const open = event => { if (event.target.tagName === 'IMG') media.current.open(event.target); };
    root?.addEventListener('click',open);
    return () => root?.removeEventListener('click',open);
  }, [ready]);
  async function uploadCover(file) {
    if (!file || progress !== null) return;
    setProgress(0);
    setError('');
    try {
      const task = await startImageUpload(file, 'covers', user, setProgress);
      if (!mounted.current) { task.cancel(); return; }
      uploadTask.current = task;
      const [image, imageColor] = await Promise.all([task.done, colorOfFile(file)]);
      if (!mounted.current) return;
      setDirty(true);
      setNotice(draft.image ? 'Cover replaced. Check its description and credit, then save.' : 'Cover added. Save to apply it.');
      // The old picture's description and credit do not belong to the new one.
      setDraft(previous => ({ ...previous, image, imageColor, ...(previous.image && { imageAlt:'', imageCredit:'' }) }));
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
  function approve(form) {
    approving.current = true;
    form.requestSubmit();
    approving.current = false;
  }
  async function sendBack(note) {
    setSaving(true); setError('');
    try {
      const formData = {intent:'sendBack',note,updatedAt:draft.updatedAt,workingVersion:draft.workingVersion};
      const post = await dispatch(updatePost({postId:id,userId:user._id,formData})).unwrap();
      discardRecovery(); setDirty(false); setDraft(editorDraft(post));
      setNotice('Sent back to the writer with your note.');
    } catch (reason) { setError(String(reason)); }
    finally { setSaving(false); }
  }
  async function save(event) {
    event.preventDefault();
    const status = approving.current ? 'published' : visibility;
    if (!draft.title.trim() || (!editor.current?.getEditor().getText().trim() && !draft.content.includes('<img'))) {
      setError('Enter a headline and article body before saving.'); return;
    }
    setSaving(true); setError('');
    try {
      const payload = editableCopy(draft);
      payload.status = status;
      if (status === 'working') payload.intent = 'saveWorkingCopy';
      if (status === 'submitted') payload.intent = 'submitWorkingCopy';
      if (status === 'scheduled') {
        const release = new Date(draft.releaseTime);
        if (!(release > new Date()) || localTime(release) !== draft.releaseTime)
          throw new Error('Choose a valid future time in your time zone.');
        payload.publishedAt = release.toISOString();
      }
      const post = await dispatch(id ? updatePost({ postId:id, userId:user._id, formData:payload }) : createPost(payload)).unwrap();
      if (post.workingCopy) {
        discardRecovery(); setDirty(false); setDraft(editorDraft(post));
        setNotice((status === 'submitted' ? 'Edits submitted for review.' : 'Private edits saved.')+' Readers still see the live article.');
        return;
      }
      const saved = post.status === 'scheduled' ? 'Publication scheduled.' :
        post.status === 'pending' ? 'Submitted for review. It stays private until it is approved.' :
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
    {recovery && draft && <aside ref={recoveryNotice} className="notice editor-recovery"><strong>This tab has unsaved work.</strong> Choose one to continue editing. {(recovery.updatedAt !== draft.updatedAt || recovery.workingVersion !== draft.workingVersion) && 'The server copy has changed.'}
      <button type="button" className="text-action" onClick={() => {
        setDraft(previous => ({ ...previous, ...recovery, updatedAt:previous.updatedAt, workingVersion:previous.workingVersion,
          savedAt:previous.savedAt, live:previous.live, waiting:previous.waiting, reviewNote:previous.reviewNote,
          status:!previous.live && ['working','submitted'].includes(recovery.status) ? previous.status : recovery.status })); setDirty(true); setRecovery(null);
      }}>Recover work</button> <button type="button" className="text-action" onClick={discardRecovery}>Discard copy</button></aside>}
    {draft?.reviewNote && <aside className="notice review-note"><strong>{user.isAdmin ? 'Your note to the writer' : 'Sent back with a note'}</strong><p>{draft.reviewNote}</p></aside>}
    {!draft ? (error ? <p role="alert">{error}</p> : <Loading label="Loading article" shape="rows" count={6} />) :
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
      <label>Subject (optional)
        <input name="subject" maxLength={100} placeholder="The game, product or tool this is about"
          value={draft.subject || ''} onChange={event=>change('subject',event.target.value)}/>
        <small>Posts with the same subject share a page, and the subject appears in the menus at the top of the site.</small>
      </label>
      {['guide','tutorial'].includes(draft.format) && <label>Checked against (optional)
        <input name="checked" maxLength={160} placeholder="patch 1.2 on 20 December 2026"
          value={draft.checked || ''} onChange={event=>change('checked',event.target.value)}/>
      </label>}
      {draft.format === 'list' && <ListFields order={draft.listOrder} empty={!draft.content.replace(/<[^>]*>/g,'').trim() && !draft.content.includes('<img')} onOrder={value=>change('listOrder',value)}
        onAdd={count=>insertEntries(editor.current.getEditor(),count)}/>}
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
      {id && <p className="full-preview"><a className="text-action" href={'/preview/'+id} target="_blank" rel="noopener">Open full page preview</a>
        <small>{dirty ? 'Save first. The page shows your last saved version.' : 'Opens in a new tab. Only the author and the site owner can see it.'}</small></p>}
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
      <div className="article-media"><label>Add images at the cursor<input ref={imageInput} type="file" multiple accept={imageTypes.join(',')} disabled={progress!==null}
          onChange={event => { const files = Array.from(event.target.files); event.target.value = ''; addImages(files); }}/>
          <small>Up to {maxImages} at once and {maxPickedMB} MB each. Large photos are shrunk for you. You can also paste or drag pictures into the article, and click one to describe or resize it.</small></label>
        <label className="site-switch"><input type="checkbox" name="as-gallery" checked={asGallery} onChange={event => setAsGallery(event.target.checked)}/>Show several images together as a gallery</label>
        <div><Button type="button" variant="outline" onClick={() => setAddingVideo(true)}>Add a video</Button></div>
        {adding && <p role="status">Adding images… {progress}%</p>}</div>
      {picture && <ImageOptions key={picture.src} image={picture} progress={progress} error={pictureError} onReplace={replacePicture} onClose={() => setPicture(null)}
        onSave={options => { updateImage(editor.current.getEditor(),picture.index,options); setPicture(null); }}
        onRemove={() => { editor.current.getEditor().deleteText(picture.index,1,'user'); setPicture(null); }}/>}
      {addingVideo && <VideoLink onClose={() => setAddingVideo(false)}
        onInsert={link => { insertion.current = insertVideo(editor.current.getEditor(),insertion.current,link); setAddingVideo(false); }}/>}
      </fieldset>
      <fieldset disabled={saving || Boolean(recovery)} className="editor-details form-stack"><h2>Publication details</h2>
      <SectionField value={draft.category} onChange={value=>change('category',value)}/>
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
      <label>Cover image<input ref={coverInput} type="file" accept="image/*" disabled={saving || progress !== null} onChange={event=>{ const [file] = event.target.files; event.target.value = ''; uploadCover(file); }}/>
        <small>{progress !== null && !adding && !picture ? 'Uploading '+progress+'%' : 'Up to '+maxPickedMB+' MB. Wide pictures work best.'}</small></label>
      {draft.image && <><ArticleCover post={draft} className="cover-thumb" fallback />
        <div className="flex flex-wrap items-center gap-3"><Button type="button" variant="outline" disabled={progress !== null} onClick={()=>coverInput.current.click()}>Replace cover</Button>
          <button type="button" className="text-action" disabled={progress !== null} onClick={()=>chooseMedia('cover')}>Remove cover</button></div></>}
      <label>Cover description<input value={draft.imageAlt || ''} maxLength={300} onChange={e=>change('imageAlt',e.target.value)}/></label>
      <label>Cover credit<input value={draft.imageCredit || ''} maxLength={200} onChange={e=>change('imageCredit',e.target.value)}/></label>
      {user.isAdmin && <label className="feature-control"><input type="checkbox" checked={Boolean(draft.featured)} onChange={e=>change('featured',e.target.checked)}/> Feature on homepage</label>}
      {draft.previousRevision && <label>Published history
        <select value="" onChange={event => {
        const revision = [draft.previousRevision, ...(draft.olderRevisions || [])][event.target.value];
        if (!revision || (dirty && !window.confirm('Replace unsaved changes with this version?'))) return;
        setDraft(previous => ({ ...previous, title:revision.title, content:revision.content,
          category:revision.category, format:articleFormat(revision.format), subject:revision.subject || null, checked:revision.checked || null, listOrder:revision.listOrder || null, review:revision.review || null, series:revision.series || null, tags:revision.tags || [], image:revision.image || '', imageAlt:revision.imageAlt || '', imageCredit:revision.imageCredit || '', imageColor:revision.imageColor || '',
          seoTitle:revision.seoTitle || '', seoDescription:revision.seoDescription || '',
          description:revision.description || '', featured:Boolean(revision.featured) }));
        setDirty(true); setNotice('Previous published copy loaded. Preview and save to apply it.');
      }}>
          <option value="">Load a version to preview</option>
          {[draft.previousRevision, ...(draft.olderRevisions || [])].map((item,index) =>
            <option key={index} value={index}>{new Date(item.updatedAt).toLocaleString()} - {item.title}</option>)}
        </select></label>}
      {user.isAdmin && draft.waiting && <ReviewDecision live={draft.live} dirty={dirty} busy={saving || progress !== null} onApprove={approve} onSendBack={sendBack}/>}
      {draft.workingVersion && <aside className="notice">
        Private edits saved {new Date(draft.savedAt).toLocaleString()}. {reviewed ? 'Choose Submit edits for review when they are ready.' : 'Choose Published to make them public.'}
        <button type="button" className="text-action" disabled={progress !== null} onClick={discardWorkingCopy}>Discard private edits</button>
      </aside>}
      <label>Visibility<select name="visibility" value={visibility} onChange={e=>change('status',e.target.value)}>
        {draft.live && <option value="working">Private edits (keep live)</option>}
        {draft.live && (reviewed || draft.waiting) && <option value="submitted">{reviewed ? 'Submit edits for review' : 'Edits waiting for review'}</option>}
        <option value="draft">Private draft</option>
        {!draft.live && (reviewed || draft.waiting) && <option value="pending">{reviewed ? 'Submit for review' : 'Waiting for review'}</option>}
        {(!reviewed || draft.status === 'scheduled') && <option value="scheduled" disabled={reviewed}>Scheduled</option>}
        <option value="archived">Archived (private)</option>
        {!reviewed && <option value="published">Published · comments open</option>}
      </select></label>
      {reviewed && <small>{draft.status === 'scheduled' ? 'This post is approved and scheduled. To change it, choose Submit for review. That cancels the release until it is approved again.'
        : 'Your posts go live after the owner approves them.'}</small>}
      {draft.live && ['draft','archived'].includes(visibility) &&
        <small>Saving removes this article from public view. Choose Private edits to keep it live.</small>}
      {draft.status === 'scheduled' && !reviewed && <label>Publish at ({Intl.DateTimeFormat().resolvedOptions().timeZone})
        <input type="datetime-local" required value={draft.releaseTime || ''} onChange={event=>change('releaseTime',event.target.value)}/>
        <small>Saving hides this article until the selected time.</small>
      </label>}
      {error && <p role="alert" className="field-error">{error}</p>}
      <Button disabled={saving || progress !== null || (reviewed && visibility === 'scheduled')}>{saving ? 'Saving…' : ({working:'Save private edits', submitted:reviewed ? 'Submit edits for review' : 'Save, keep waiting', pending:reviewed ? 'Submit for review' : 'Save, keep waiting',draft:'Save private draft', scheduled:'Schedule publication', archived:'Save to archive', published:'Save and publish'})[visibility]}</Button></fieldset></form>}
  </main>;
}

ArticleEditor.propTypes = { id: T.string, source: T.string };
