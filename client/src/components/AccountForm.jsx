import T from 'prop-types';
import { useState } from 'react';
import { articleReturn } from '@/lib/signInReturn';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { signInStart, signInFailure, signInSuccess } from '@/redux/user/userSlice';
import { useSite } from '@/lib/site';
import { Button } from './ui/button';
import { Input } from './ui/input';
import OAuth from './OAuth';

export default function AccountForm({ register = false }) {
  const site = useSite();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { state } = useLocation();
  async function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    if (!register) dispatch(signInStart());
    try {
      const response = await fetch('/api/auth/' + (register ? 'signup' : 'signin'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fields)
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Unable to complete sign-in.');
      if (!register) dispatch(signInSuccess(data));
      navigate(register ? '/sign-in' : articleReturn(state), { replace:true, state:register ? state : null });
    } catch (err) {
      setError(err.message);
      if (!register) dispatch(signInFailure(err.message));
    } finally { setBusy(false); }
  }
  return <main id="main-content" tabIndex={-1} className="account-page"><h1>{register ? 'Create an account' : 'Welcome back.'}</h1>
    <form onSubmit={submit} className="form-stack">
      {register && <label>Username<Input name="username" autoComplete="username" required /></label>}
      <label>Email address<Input type="email" name="email" autoComplete="email" required /></label>
      <label>Password<Input type="password" name="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 8 : undefined} required /></label>
      {!register && <Link className="text-action" to="/reset-password">Forgot password?</Link>}
      {error && <p role="alert" className="field-error">{error}</p>}
      <Button disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</Button>
    </form><div className="form-divider">or</div><OAuth returnTo={articleReturn(state)}/>
    <p className="account-switch">{register ? 'Already registered? ' : 'New to ' + site.name + '? '}<Link state={state} to={register ? '/sign-in' : '/sign-up'}>{register ? 'Sign in' : 'Create an account'}</Link></p></main>;
}

AccountForm.propTypes = { register: T.bool };
