import T from 'prop-types';
import { useState } from 'react';
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, AlertDialogTrigger, AlertDialogCancel, AlertDialogFooter } from './ui/alert-dialog';
import { Button } from './ui/button';
export default function ConfirmRemoval({ entity, name, endpoint, onRemoved }) {
  const [open,setOpen]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function remove() {
    setBusy(true); setError('');
    try {
      const res=await fetch(endpoint,{method:'DELETE'});
      if (!res.ok) throw new Error((await res.json()).message || 'Deletion failed.');
      setOpen(false); onRemoved();
    } catch(err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <AlertDialog open={open} onOpenChange={next=>{if(!busy){setError('');setOpen(next);}}}>
    <AlertDialogTrigger asChild><button className="delete-link" aria-label={'Delete '+entity+' '+name}>Delete</button></AlertDialogTrigger>
    <AlertDialogContent><AlertDialogTitle>Delete this {entity}?</AlertDialogTitle><AlertDialogDescription>“{name}” will be permanently deleted.</AlertDialogDescription>
    {error && <p role="alert" className="field-error">{error}</p>}<AlertDialogFooter><AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
    <Button variant="destructive" onClick={remove} disabled={busy}>{busy?'Deleting…':'Delete '+entity}</Button></AlertDialogFooter></AlertDialogContent></AlertDialog>;
}

ConfirmRemoval.propTypes = { entity:T.string, name:T.string, endpoint:T.string.isRequired, onRemoved:T.func.isRequired };
