import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Logo from '../components/Logo';
import { Field } from '../components/ui';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(identifier, password);
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-void flex items-center justify-center px-6">
      <div className="w-full max-w-md">
        <div className="flex justify-center mb-10"><Link to="/"><Logo size={44} /></Link></div>
        <form onSubmit={submit} className="card p-8 space-y-5">
          <h1 className="text-white text-2xl font-bold">Welcome back</h1>
          <Field label="Email, username, or phone">
            <input className="input" value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoFocus required />
          </Field>
          <Field label="Password">
            <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </Field>
          {error && <p className="text-neon-pink text-sm">{error}</p>}
          <button className="btn-primary w-full" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
          <p className="text-white/40 text-sm text-center">
            New here? <Link to="/signup" className="text-white hover:text-neon-amber transition-colors">Create an account</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
