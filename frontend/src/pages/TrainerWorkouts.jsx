import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api } from '../api/client';
import MultiDateCalendar, { todayIso } from '../components/MultiDateCalendar';
import Shell from '../components/Shell';
import { SleekSpinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';

const fmtDate = (iso) =>
  new Date(iso.length === 10 ? `${iso}T00:00:00` : iso)
    .toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

/* Schedule a single client's copy of a workout without leaving the tab. */
function ScheduleModal({ workoutTitle, clientName, initialDates, onSubmit, onClose }) {
  const [selected, setSelected] = useState(() => new Set(initialDates));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const toggle = (dayIso) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(dayIso)) next.delete(dayIso);
      else next.add(dayIso);
      return next;
    });

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      await onSubmit([...selected].sort());
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-6" onClick={onClose}>
      <div className="card p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-1">
          <h3 className="text-white font-semibold">Schedule workout</h3>
          <button className="text-white/40 hover:text-white" onClick={onClose}>✕</button>
        </div>
        <p className="text-white/40 text-sm mb-5">
          “{workoutTitle}” for {clientName} — tap dates to add or remove them.
        </p>

        <div className="mb-5">
          <MultiDateCalendar selected={selected} onToggle={toggle} />
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-white/40 text-sm">
            {selected.size} date{selected.size !== 1 && 's'} selected
          </span>
          <div className="flex gap-2">
            <button className="btn-ghost py-2 text-sm" onClick={onClose}>Cancel</button>
            <button className="btn-primary py-2 text-sm" onClick={save} disabled={saving}>
              {saving ? 'Saving…' : 'Save schedule'}
            </button>
          </div>
        </div>
        {error && <p className="text-neon-pink text-sm mt-3">{error}</p>}
      </div>
    </div>
  );
}

export default function TrainerWorkouts() {
  const { user } = useAuth();
  const [workouts, setWorkouts] = useState(null);
  const [clients, setClients] = useState([]);
  const [clientFilter, setClientFilter] = useState('all'); // 'all' | 'unassigned' | client id
  const [clientQuery, setClientQuery] = useState('');
  const [expanded, setExpanded] = useState(null); // group key with its client list open
  const [scheduling, setScheduling] = useState(null); // { workoutId, clientName, title, dates }

  useEffect(() => {
    api.get('/workouts').then(setWorkouts).catch(() => setWorkouts([]));
    api.get('/users/clients').then(setClients).catch(() => {});
  }, []);

  const clientName = useMemo(
    () => Object.fromEntries(clients.map((c) => [c.id, c.name])),
    [clients]
  );

  // One row per distinct workout (grouped by title): per-client copies made
  // when assigning collapse into the original.
  const groups = useMemo(() => {
    if (!workouts) return null;
    const map = new Map();
    for (const w of workouts) {
      const key = w.title.trim().toLowerCase();
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(w);
    }
    return [...map.values()]
      .map((group) => {
        const oldestFirst = [...group].sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));
        // One entry per client this workout is assigned to, with its schedule.
        const byClient = new Map();
        for (const w of group) {
          if (!w.assigned_to_client_id) continue;
          const prev = byClient.get(w.assigned_to_client_id);
          const dates = [...(w.scheduled_dates || [])].sort();
          if (prev) {
            prev.dates = [...new Set([...prev.dates, ...dates])].sort();
            prev.workoutIds.push(w.id);
          } else {
            byClient.set(w.assigned_to_client_id, {
              clientId: w.assigned_to_client_id,
              dates,
              workoutIds: [w.id],
            });
          }
        }
        const assignments = [...byClient.values()];
        return {
          key: group[0].title.trim().toLowerCase(),
          rep: group.find((w) => !w.assigned_to_client_id) || oldestFirst[0],
          createdAt: oldestFirst[0]?.created_at, // when the workout was first built
          assignments,
          clientCount: assignments.length,
          unscheduled: assignments.filter((a) => a.dates.length === 0).length,
          ids: group.map((w) => w.id),
        };
      })
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [workouts]);

  const visibleClients = useMemo(() => {
    const q = clientQuery.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((c) => `${c.name} ${c.username}`.toLowerCase().includes(q));
  }, [clients, clientQuery]);

  if (user?.role !== 'trainer') return <Navigate to="/dashboard" replace />;
  if (!groups) return <SleekSpinner />;

  const filtered = groups.filter((g) => {
    if (clientFilter === 'all') return true;
    if (clientFilter === 'unassigned') return g.clientCount === 0;
    return g.assignments.some((a) => a.clientId === clientFilter);
  });

  const remove = async (e, g) => {
    e.preventDefault();
    e.stopPropagation();
    const msg = g.clientCount > 0
      ? `Delete “${g.rep.title}”? It is assigned to ${g.clientCount} client${g.clientCount !== 1 ? 's' : ''} — their copies and schedules will be removed too.`
      : `Delete “${g.rep.title}”?`;
    if (!window.confirm(msg)) return;
    try {
      await Promise.all(g.ids.map((id) => api.del(`/workouts/${id}`)));
      setWorkouts(workouts.filter((w) => !g.ids.includes(w.id)));
    } catch {
      // Partial failure — reload so the list reflects what actually remains.
      api.get('/workouts').then(setWorkouts).catch(() => {});
    }
  };

  const toggleAssigned = (e, key) => {
    e.preventDefault();
    e.stopPropagation();
    setExpanded(expanded === key ? null : key);
  };

  const openSchedule = (g, a) =>
    setScheduling({
      workoutId: a.workoutIds[0],
      clientName: clientName[a.clientId] || 'this client',
      title: g.rep.title,
      dates: a.dates,
    });

  // The label covers every unscheduled client: schedule straight away when
  // there is only one, otherwise open the list so the trainer picks.
  const scheduleFromLabel = (e, g) => {
    e.preventDefault();
    e.stopPropagation();
    const pending = g.assignments.filter((a) => a.dates.length === 0);
    if (pending.length === 1) openSchedule(g, pending[0]);
    else setExpanded(g.key);
  };

  const saveSchedule = async (dates) => {
    const r = await api.put(`/programs/workouts/${scheduling.workoutId}/schedule`, { dates });
    setWorkouts((prev) =>
      prev.map((w) => (w.id === scheduling.workoutId ? { ...w, scheduled_dates: r.dates } : w))
    );
    setScheduling(null);
  };

  const filterButton = (value, label, count) => (
    <button
      key={value}
      className={`w-full text-left px-3 py-2 rounded-xl text-sm transition-all duration-200 flex items-center justify-between gap-2 ${
        clientFilter === value ? 'bg-white/10 text-white' : 'text-white/50 hover:text-white hover:bg-white/5'
      }`}
      onClick={() => setClientFilter(value)}
    >
      <span className="truncate">{label}</span>
      <span className="text-white/25 text-xs shrink-0">{count}</span>
    </button>
  );

  const today = todayIso();

  return (
    <Shell>
      <div className="flex items-center justify-between mb-10">
        <div>
          <h1 className="text-white text-3xl font-bold">Workouts</h1>
          <p className="text-white/40 mt-1">Every program you've ever built.</p>
        </div>
        <Link to="/workouts/new" className="btn-primary">+ Build workout</Link>
      </div>

      <div className="grid lg:grid-cols-[260px_1fr] gap-8 items-start">
        {/* ---------- Left: client filter ---------- */}
        <aside className="card p-4 lg:sticky lg:top-6">
          <h2 className="text-white/50 text-xs font-semibold uppercase tracking-wider mb-3 px-1">Filter by client</h2>
          <input
            className="input py-2 px-3 text-sm mb-3"
            placeholder="Search clients…"
            value={clientQuery}
            onChange={(e) => setClientQuery(e.target.value)}
          />
          <div className="space-y-1 max-h-[55vh] overflow-y-auto pr-1">
            {filterButton('all', 'All workouts', groups.length)}
            {filterButton('unassigned', 'Unassigned', groups.filter((g) => g.clientCount === 0).length)}
            <div className="h-px bg-white/5 my-2" />
            {visibleClients.length === 0 && (
              <p className="text-white/25 text-xs px-3 py-3">
                {clients.length === 0 ? 'No clients yet.' : `No clients match “${clientQuery}”.`}
              </p>
            )}
            {visibleClients.map((c) =>
              filterButton(c.id, c.name, groups.filter((g) => g.assignments.some((a) => a.clientId === c.id)).length)
            )}
          </div>
        </aside>

        {/* ---------- Right: workout list ---------- */}
        <div>
          {filtered.length === 0 ? (
            <div className="card p-14 text-center">
              <p className="text-white/30 mb-6">
                {groups.length === 0
                  ? 'No workouts yet. Drag, drop, done — build your first program.'
                  : 'No workouts match this filter.'}
              </p>
              {groups.length === 0
                ? <Link to="/workouts/new" className="btn-primary">Build your first workout</Link>
                : <button className="btn-ghost" onClick={() => setClientFilter('all')}>Show all workouts</button>}
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map((g) => (
                <div key={g.key}>
                  <Link to={`/workouts/${g.rep.id}`} className="card-hover p-5 flex items-center justify-between block">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-white font-semibold">{g.rep.title}</span>
                        {g.unscheduled > 0 && (
                          <button
                            className="text-[11px] uppercase tracking-wider px-2 py-0.5 rounded-full border border-neon-pink/40 text-neon-pink hover:bg-neon-pink/10 hover:border-neon-pink transition-all"
                            title="Schedule this workout"
                            onClick={(e) => scheduleFromLabel(e, g)}
                          >
                            {g.unscheduled === g.clientCount ? 'Not scheduled' : `${g.unscheduled} not scheduled`}
                          </button>
                        )}
                      </div>
                      <div className="text-white/40 text-sm mt-1">
                        {g.rep.exercises.length} exercise{g.rep.exercises.length !== 1 && 's'}
                        {g.clientCount > 0 ? (
                          <>
                            {' · '}
                            <button
                              className="text-neon-amber/80 hover:text-neon-amber underline underline-offset-2 transition-colors"
                              title="Show which clients this is assigned to"
                              onClick={(e) => toggleAssigned(e, g.key)}
                            >
                              assigned to {g.clientCount} client{g.clientCount !== 1 && 's'}
                              {expanded === g.key ? ' ▴' : ' ▾'}
                            </button>
                          </>
                        ) : (
                          ' · unassigned'
                        )}
                        {g.createdAt && ` · ${fmtDate(g.createdAt)}`}
                      </div>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <button
                        className="text-white/20 hover:text-neon-pink transition-colors text-lg"
                        title="Delete workout"
                        onClick={(e) => remove(e, g)}
                      >
                        ✕
                      </button>
                      <span className="text-white/20">→</span>
                    </div>
                  </Link>

                  {expanded === g.key && (
                    <div className="card bg-graphite/60 mt-2 p-4 space-y-2">
                      {g.assignments.map((a) => {
                        const next = a.dates.find((d) => d >= today);
                        return (
                          <div key={a.clientId} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                            <Link
                              to={`/clients/${a.clientId}/program`}
                              className="text-white hover:text-neon-amber transition-colors"
                            >
                              {clientName[a.clientId] || 'Unknown client'}
                            </Link>
                            <button
                              className={`text-xs underline underline-offset-2 transition-colors ${
                                a.dates.length === 0
                                  ? 'text-neon-pink/80 hover:text-neon-pink'
                                  : 'text-white/40 hover:text-white'
                              }`}
                              title="Open the calendar for this client"
                              onClick={() => openSchedule(g, a)}
                            >
                              {a.dates.length === 0 ? (
                                'Not scheduled — add dates'
                              ) : (
                                <>
                                  {a.dates.length} date{a.dates.length !== 1 && 's'}
                                  {next ? ` · next ${fmtDate(next)}` : ` · last ${fmtDate(a.dates[a.dates.length - 1])}`}
                                </>
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {scheduling && (
        <ScheduleModal
          workoutTitle={scheduling.title}
          clientName={scheduling.clientName}
          initialDates={scheduling.dates}
          onSubmit={saveSchedule}
          onClose={() => setScheduling(null)}
        />
      )}
    </Shell>
  );
}
