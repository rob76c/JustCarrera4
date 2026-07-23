import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api } from '../api/client';
import Shell from '../components/Shell';
import { SleekSpinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';

const fmtDateTime = (iso) =>
  iso
    ? new Date(iso).toLocaleString(undefined, {
        month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
      })
    : null;

const fmtDate = (iso) =>
  iso
    ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    : null;

const fmtDob = (s) => {
  if (!s) return null;
  const d = new Date(`${s}T00:00:00`);
  return Number.isNaN(d.getTime()) ? s : fmtDate(d.toISOString());
};

const fmtHeight = (cm, units) => {
  if (cm == null) return null;
  if (units === 'metric') return `${cm} cm`;
  const totalInches = Math.round(cm / 2.54);
  return `${Math.floor(totalInches / 12)}'${totalInches % 12}"`;
};

const fmtWeight = (kg, units) => {
  if (kg == null) return null;
  return units === 'metric' ? `${kg} kg` : `${Math.round(kg * 2.20462)} lb`;
};

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : null);

function Avatar({ name, size = 'w-9 h-9 text-sm' }) {
  return (
    <div className={`${size} rounded-full bg-gradient-to-br from-neon-pink/40 to-neon-amber/40 flex items-center justify-center text-white font-bold shrink-0`}>
      {name?.[0] || '?'}
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5 border-b border-white/5">
      <span className="text-white/40 text-sm whitespace-nowrap">{label}</span>
      <span className="text-white text-sm text-right">{value ?? '—'}</span>
    </div>
  );
}

function StatCard({ label, value }) {
  return (
    <div className="card p-5 text-center">
      <div className="text-3xl font-black text-white">{value}</div>
      <div className="text-white/40 text-xs mt-1.5 uppercase tracking-wider">{label}</div>
    </div>
  );
}

function Summary({ s }) {
  const compliance = s.compliance || {};
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="card p-6 flex flex-wrap items-center gap-4">
        <Avatar name={s.name} size="w-16 h-16 text-2xl" />
        <div className="flex-1 min-w-0">
          <h2 className="text-white text-2xl font-bold">{s.name}</h2>
          <div className="text-white/40 text-sm">@{s.username} · {s.email}</div>
        </div>
        <Link to={`/clients/${s.id}/program`} className="btn-primary py-2.5 text-sm whitespace-nowrap">
          Training Program
        </Link>
      </div>

      {/* Totals */}
      <div className="grid grid-cols-2 gap-4">
        <StatCard label="Total workouts" value={s.total_workouts} />
        <StatCard label="Total cardio activities" value={s.total_cardio_activities} />
      </div>

      {/* Exercise compliance */}
      <section className="card p-6">
        <h3 className="text-white/50 text-sm font-semibold uppercase tracking-wider mb-4">Exercise compliance</h3>
        {compliance.percent == null ? (
          <p className="text-white/30 text-sm">No workouts assigned yet.</p>
        ) : (
          <>
            <div className="flex items-baseline gap-3 mb-3">
              <span className="text-4xl font-black bg-gradient-to-r from-neon-pink to-neon-amber bg-clip-text text-transparent">
                {compliance.percent}%
              </span>
              <span className="text-white/40 text-sm">
                {compliance.completed_sets} of {compliance.total_sets} assigned sets logged
              </span>
            </div>
            <div className="h-2 rounded-full bg-white/5 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-neon-pink to-neon-amber transition-all duration-500"
                style={{ width: `${compliance.percent}%` }}
              />
            </div>
          </>
        )}
      </section>

      {/* Body weight */}
      <section className="card p-6">
        <h3 className="text-white/50 text-sm font-semibold uppercase tracking-wider mb-4">Body weight</h3>
        {s.body_weight_kg == null ? (
          <p className="text-white/30 text-sm">No body weight on file.</p>
        ) : (
          <div className="flex items-baseline gap-3">
            <span className="text-4xl font-black text-white">{fmtWeight(s.body_weight_kg, s.units)}</span>
            <span className="text-white/40 text-sm">
              {s.units === 'metric' ? fmtWeight(s.body_weight_kg, 'imperial') : `${s.body_weight_kg} kg`}
            </span>
          </div>
        )}
      </section>

      {/* Details */}
      <section className="card p-6">
        <h3 className="text-white/50 text-sm font-semibold uppercase tracking-wider mb-2">Details</h3>
        <div className="grid md:grid-cols-2 gap-x-12">
          <Row label="Last signed in" value={fmtDateTime(s.last_signed_in)} />
          <Row label="Last message sent" value={fmtDateTime(s.last_message_sent)} />
          <Row label="Last message received" value={fmtDateTime(s.last_message_received)} />
          <Row label="Assigned to trainer" value={s.assigned_trainer} />
          <Row label="Assigned to location" value={s.assigned_location} />
          <Row label="Gym address" value={s.gym_address} />
          <Row label="Email" value={s.email} />
          <Row label="Age" value={s.age} />
          <Row label="Date of birth" value={fmtDob(s.date_of_birth)} />
          <Row label="Height" value={fmtHeight(s.height_cm, s.units)} />
          <Row label="Activity level" value={cap(s.activity_level)} />
          <Row label="Country" value={s.country} />
          <Row label="State/Province" value={s.state_province} />
          <Row label="Added on" value={fmtDate(s.added_on)} />
          <Row label="Trial status" value={cap(s.trial_status)} />
          <Row label="Timezone" value={s.timezone} />
          <Row label="Calendar look-ahead" value={s.calendar_lookahead_days != null ? `${s.calendar_lookahead_days} days` : null} />
          <Row label="Units" value={cap(s.units)} />
          <Row label="Meal workflow" value={cap(s.meal_workflow)} />
        </div>
      </section>
    </div>
  );
}

export default function TrainerClients() {
  const { user } = useAuth();
  const [clients, setClients] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/users/clients').then(setClients).catch(() => setClients([]));
  }, []);

  const select = (id) => {
    setSelectedId(id);
    setSummary(null);
    setError('');
    setSummaryLoading(true);
    api.get(`/users/clients/${id}/summary`)
      .then(setSummary)
      .catch((err) => setError(err.message))
      .finally(() => setSummaryLoading(false));
  };

  if (user?.role !== 'trainer') return <Navigate to="/dashboard" replace />;
  if (!clients) return <SleekSpinner />;

  return (
    <Shell>
      <div className="mb-10">
        <h1 className="text-white text-3xl font-bold">Clients</h1>
        <p className="text-white/40 mt-1">
          {clients.length} client{clients.length !== 1 && 's'} — select one to see their summary.
        </p>
      </div>

      <div className="grid lg:grid-cols-[300px_1fr] gap-8 items-start">
        {/* Client list */}
        <section className="space-y-2">
          {clients.length === 0 && (
            <div className="card p-8 text-center text-white/30 text-sm">No clients registered yet.</div>
          )}
          {clients.map((c) => (
            <button
              key={c.id}
              className={`card w-full text-left p-4 flex items-center gap-3 transition-all ${
                selectedId === c.id ? 'border-neon-pink/60 shadow-glow' : 'hover:border-white/20'
              }`}
              onClick={() => select(c.id)}
            >
              <Avatar name={c.name} />
              <div className="min-w-0">
                <div className="text-white text-sm font-medium truncate">{c.name}</div>
                <div className="text-white/30 text-xs truncate">@{c.username}</div>
              </div>
            </button>
          ))}
        </section>

        {/* Summary panel */}
        <section>
          {!selectedId && (
            <div className="card p-14 text-center text-white/30">
              Select a client to view their summary.
            </div>
          )}
          {summaryLoading && (
            <div className="card p-14 flex justify-center">
              <div className="w-8 h-8 rounded-full border-2 border-white/10 border-t-neon-pink animate-spin" />
            </div>
          )}
          {error && !summaryLoading && (
            <div className="card p-8 text-center text-neon-pink text-sm">{error}</div>
          )}
          {summary && !summaryLoading && <Summary s={summary} />}
        </section>
      </div>
    </Shell>
  );
}
