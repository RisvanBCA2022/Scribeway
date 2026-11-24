import T from 'prop-types';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { getDownloadURL } from 'firebase/storage';
import { startImageUpload } from '@/lib/uploadImage';
import ReactQuill from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';
import { createPost, updatePost, fetchPost } from '@/actions/postActions';
import { topics, topicName } from '@/lib/topics';
import ArticleCover from './ArticleCover';
import DraftPreview from './DraftPreview';
import { Button } from './ui/button';

const editorModules = { table:true, toolbar: [
  [{ header: [2, 3, false] }], ['bold', 'italic', 'underline'], ['blockquote', 'code-block'],
  [{ list: 'ordered' }, { list: 'bullet' }], ['link', 'clean']
] };

export default function ArticleEditor({ id }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector(state => state.user.currentUser);
  const mounted = useRef(true);
  const [draft, setDraft] = useState(id ? null : { title: '', content: '', category:'uncategorized', status:'draft' });
  const [dirty, setDirty] = useState(false);
  const { state } = useLocation();
  const [notice, setNotice] = useState(state?.saved ? 'Draft saved.' : '');
  const cacheKey = 'scribeway:draft:' + user._id + ':' + (id || 'new');
  const [recovery, setRecovery] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(cacheKey)); } catch { return null; }
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(null);
  const [file, setFile] = useState(null);
  const uploadTask = useRef(null);
  const editor = useRef(null);
  useEffect(() => {
    let active = true; mounted.current = true;
    if (id) dispatch(fetchPost(id)).unwrap().then(post => {
      if (!active) return;
      if (!post) setError('Article unavailable.');
      else setDraft({ ...post, status:post.status || 'published' });
    }).catch(reason => { if (active) setError(String(reason)); });
    return () => { active = false; mounted.current = false; uploadTask.current?.cancel(); };
  }, [id, dispatch]);
  const ready = Boolean(draft);
  useEffect(() => {
    const body = editor.current?.getEditor().root;
    if (body) { body.setAttribute('role','textbox'); body.setAttribute('aria-label','Article body'); body.setAttribute('aria-multiline','true'); }
    const toolbar = editor.current?.getEditor().getModule('toolbar')?.container;
    toolbar?.querySelectorAll('button').forEach(button => {
      const format = Array.from(button.classList).find(name => name.startsWith('ql-'))?.slice(3);
      const labels = { 'code-block': 'Code block', blockquote:'Block quotation', bold: 'Bold', italic: 'Italic', underline: 'Underline', link: 'Insert link', clean: 'Clear formatting', list: button.value === 'ordered' ? 'Numbered list' : 'Bulleted list' };
      if (labels[format]) button.setAttribute('aria-label', labels[format]);
    });
  }, [ready]);
  useEffect(() => {
    if (!dirty || !draft) return;
    const warn = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    try {
      const copy = { ...draft };
      delete copy.previousRevision;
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
  async function insertImage(event) {
    const input = event.currentTarget;
    const image = input.files[0];
    input.value = '';
    if (!image) return;
    const quill = editor.current.getEditor();
    const index = quill.getSelection()?.index ?? quill.getLength()-1;
    setProgress(0); setError('');
    try {
      const {task} = await startImageUpload(image,'covers',user);
      if (!mounted.current) { task.cancel(); return; }
      uploadTask.current = task;
      await task;
      const url = await getDownloadURL(task.snapshot.ref);
      if (!mounted.current) return;
      const position = Math.min(index,quill.getLength()-1);
      quill.insertEmbed(position,'image',url,'user');
      if (inlineAlt.trim()) quill.formatText(position,1,'alt',inlineAlt.trim(),'user');
      setInlineAlt('');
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
  async function save(event) {
    event.preventDefault();
    if (!draft.title.trim() || (!editor.current?.getEditor().getText().trim() && !draft.content.includes('<img'))) {
      setError('Enter a headline and article body before saving.'); return;
    }
    setSaving(true); setError('');
    try {
      const post = await dispatch(id ? updatePost({ postId:id, userId:user._id, formData:draft }) : createPost(draft)).unwrap();
      discardRecovery(); setDirty(false); setDraft(post); setNotice('Draft saved.');
      if (post.status !== 'draft') navigate('/posts/' + post.slug);
      else if (!id) navigate('/update-post/' + post._id, { replace:true, state:{ saved:true } });
    } catch (reason) { setError(String(reason)); }
    finally { setSaving(false); }
  }
  return <main id="main-content" tabIndex={-1} className="utility-page editor-page"><Link className="back-link" to="/dashboard?tab=posts">← Articles</Link>
    <h1>{id ? 'Edit article' : 'New article'}</h1>
    {notice && <p role="status" className="field-success">{notice}</p>}
    {recovery && draft && <aside className="notice">This tab has unsaved work. {recovery.updatedAt !== draft.updatedAt && 'The server copy has changed.'}
      <button type="button" className="text-action" onClick={() => {
        setDraft(previous => ({ ...previous, ...recovery, updatedAt:previous.updatedAt })); setDirty(true); setRecovery(null);
      }}>Recover work</button> <button type="button" onClick={discardRecovery}>Discard copy</button></aside>}
    {!draft ? <p role="status">{error || 'Loading article…'}</p> :
    <form onSubmit={save} className="editor-grid"><fieldset className="editor-writing" disabled={saving || Boolean(recovery)}>
      <label>Headline<input className="headline-input" required value={draft.title} onChange={e=>change('title',e.target.value)}/></label>
      <label>Summary<textarea rows={2} maxLength={400} value={draft.description || ''} onChange={e=>change('description',e.target.value)} /></label>
      <DraftPreview draft={draft}/>
      <h2>Article body</h2><ReactQuill readOnly={saving || Boolean(recovery)} ref={editor} modules={editorModules} theme="snow" value={draft.content}
        onChange={(html, _delta, source) => { if (source === 'user') change('content', html); }}/>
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
      <label>Tags (comma-separated)<input maxLength={327} value={(draft.tags || []).join(',')} onChange={e=>change('tags',e.target.value.split(','))}/></label>
      <label>Cover image<input type="file" accept="image/*" disabled={saving || progress !== null} onChange={e=>setFile(e.target.files[0])}/></label>
      {draft.image && <ArticleCover post={draft} className="cover-thumb" />}
      <Button type="button" variant="outline" disabled={!file || progress !== null || saving} onClick={upload}>{progress === null ? 'Upload cover' : 'Uploading '+progress+'%'}</Button>
      <label>Cover description<input value={draft.imageAlt || ''} maxLength={300} onChange={e=>change('imageAlt',e.target.value)}/></label>
      <label>Cover credit<input value={draft.imageCredit || ''} maxLength={200} onChange={e=>change('imageCredit',e.target.value)}/></label>
      {user.isAdmin && <label className="feature-control"><input type="checkbox" checked={Boolean(draft.featured)} onChange={e=>change('featured',e.target.checked)}/> Feature on homepage</label>}
      {draft.previousRevision && <button type="button" className="text-action" onClick={() => {
        const revision = draft.previousRevision;
        setDraft(previous => ({ ...previous, title:revision.title, content:revision.content,
          category:revision.category, tags:revision.tags || [], image:revision.image || '', imageAlt:revision.imageAlt || '', imageCredit:revision.imageCredit || '',
          description:revision.description || '', featured:Boolean(revision.featured) }));
        setDirty(true); setNotice('Previous published copy loaded. Preview and save to apply it.');
      }}>Load previous published version</button>}
      <label>Visibility<select value={draft.status} onChange={e=>change('status',e.target.value)}><option value="draft">Private draft</option><option value="published">Published · comments open</option></select></label>
      {error && <p role="alert" className="field-error">{error}</p>}
      <Button disabled={saving || progress !== null}>{saving ? 'Saving…' : draft.status === 'draft' ? 'Save private draft' : 'Save and publish'}</Button></fieldset></form>}
  </main>;
}

ArticleEditor.propTypes = { id: T.string };
