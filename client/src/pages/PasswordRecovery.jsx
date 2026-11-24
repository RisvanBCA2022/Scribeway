import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

export default function PasswordRecovery() {
  const [token] = useState(() => location.hash.slice(1));
  const [busy,setBusy] = useState(false);
  const [result,setResult] = useState('');
  const [error,setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/auth/' + (token ? 'reset-password':'request-reset'), {
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(token ? {...fields,token} : fields)
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.message || 'Recovery failed.');
      setResult(data.message);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <main id="main-content" tabIndex={-1} className="account-page"><h1>Reset password</h1>
    {result ? <p role="status">{result}</p> : <form className="form-stack" onSubmit={submit}>
      {token ? <label>New password<Input type="password" name="password" autoComplete="new-password" minLength={8} required/></label>
        : <><p>For password accounts, request a recovery email. If you joined with Google, use Google sign-in.</p>
        <label>Email address<Input type="email" name="email" autoComplete="email" required/></label></>}
      {error && <p className="field-error" role="alert">{error}</p>}
      <Button disabled={busy}>{busy ? 'Please wait…' : token ? 'Set password' : 'Send recovery email'}</Button>
    </form>}
    <Link className="text-action" to="/sign-in">Back to sign in</Link>
  </main>;
}
