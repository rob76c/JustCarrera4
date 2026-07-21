import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Logo from '../components/Logo';
import { Field, SelectCard } from '../components/ui';

export default function Signup() {
  const { signup } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', username: '', phone: '', password: '', role: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (!form.role) return setError('Choose Trainer or Client to continue');
    setError('');
    setBusy(true);
    try {
      const user = await signup({ ...form, phone: form.phone || null });
      navigate(user.role === 'client' ? '/onboarding' : '/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-void flex items-center justify-center px-6 py-12">
      <div className="w-full max-w-md">
        <div className="flex justify-center mb-10"><Link to="/"><Logo size={44} /></Link></div>
        <form onSubmit={submit} className="card p-8 space-y-5">
          <h1 className="text-white text-2xl font-bold">Create your account</h1>
          <Field label="Full name"><input className="input" value={form.name} onChange={set('name')} required /></Field>
          <Field label="Email"><input className="input" type="email" value={form.email} onChange={set('email')} required /></Field>
          <Field label="Username"><input className="input" value={form.username} onChange={set('username')} required minLength={3} /></Field>
          <Field label="Phone (optional)"><input className="input" type="tel" value={form.phone} onChange={set('phone')} /></Field>
          <Field label="Password"><input className="input" type="password" value={form.password} onChange={set('password')} required minLength={8} /></Field>

          <div>
            <span className="block text-sm text-white/50 mb-2">I am a…</span>
            <div className="grid grid-cols-2 gap-3">
              <SelectCard
                active={form.role === 'trainer'} title="Trainer"
                subtitle="Build & assign programs"
                onClick={() => setForm({ ...form, role: 'trainer' })}
              />
              <SelectCard
                active={form.role === 'client'} title="Client"
                subtitle="Train & track progress"
                onClick={() => setForm({ ...form, role: 'client' })}
              />
            </div>
          </div>

          {error && <p className="text-neon-pink text-sm">{error}</p>}
          <button className="btn-primary w-full" disabled={busy}>
            {busy ? 'Creating…' : 'Create account'}
          </button>
          <p className="text-white/40 text-sm text-center">
            Already registered? <Link to="/login" className="text-white hover:text-neon-amber transition-colors">Sign in</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
