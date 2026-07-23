import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { api } from '../api/client';
import Shell from '../components/Shell';
import { SleekSpinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

const iso = (y, m, d) =>
  `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/* Month calendar where any day can be toggled on/off the schedule. */
function ScheduleModal({ workout, initialDates, onSave, onClose }) {
  const now = new Date();
  const [view, setView] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [selected, setSelected] = useState(() => new Set(initialDates));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const todayIso = iso(now.getFullYear(), now.getMonth(), now.getDate());
  const daysInMonth = new Date(view.y, view.m + 1, 0).getDate();
  const firstWeekday = (new Date(view.y, view.m, 1).getDay() + 6) % 7; // Monday-first

  const shift = (delta) => {
    const d = new Date(view.y, view.m + delta, 1);
    setView({ y: d.getFullYear(), m: d.getMonth() });
  };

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
      const dates = [...selected].sort();
      const r = await api.put(`/programs/workouts/${workout.id}/schedule`, { dates });
      onSave(workout.id, r.dates);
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
        <p className="text-white/40 text-sm mb-5">{workout.title} — tap dates to add or remove them.</p>

        <div className="flex items-center justify-between mb-4">
          <button className="btn-ghost py-1.5 px-4 text-sm" onClick={() => shift(-1)}>←</button>
          <span className="text-white font-semibold">{MONTHS[view.m]} {view.y}</span>
          <button className="btn-ghost py-1.5 px-4 text-sm" onClick={() => shift(1)}>→</button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center mb-5">
          {WEEKDAYS.map((d) => (
            <div key={d} className="text-white/30 text-xs font-semibold uppercase tracking-wider py-2">{d}</div>
          ))}
          {Array.from({ length: firstWeekday }).map((_, i) => <div key={`pad-${i}`} />)}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const day = i + 1;
            const dayIso = iso(view.y, view.m, day);
            const isSelected = selected.has(dayIso);
            const isToday = dayIso === todayIso;
            return (
              <div key={day} className="flex items-center justify-center py-0.5">
                <button
                  type="button"
                  onClick={() => toggle(dayIso)}
                  className={`w-9 h-9 flex items-center justify-center rounded-full text-sm transition-all duration-200 ${
                    isSelected
                      ? 'bg-gradient-to-br from-neon-pink to-neon-amber text-black font-bold shadow-glow'
                      : isToday
                        ? 'border border-neon-pink/60 text-white hover:bg-white/10'
                        : 'text-white/50 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {day}
                </button>
              </div>
            );
          })}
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

function WorkoutRow({ w, dates, onSchedule }) {
  const upcoming = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return (dates || []).filter((d) => d >= today).sort();
  }, [dates]);

  return (
    <div className="card bg-graphite/60 p-4 flex flex-wrap items-center gap-3">
      <Link to={`/workouts/${w.id}`} className="flex-1 min-w-0 group">
        <div className="text-white font-medium truncate group-hover:text-neon-amber transition-colors">{w.title}</div>
        <div className="text-white/30 text-xs mt-0.5">
          {w.exercises.length} exercise{w.exercises.length !== 1 && 's'}
          {dates?.length > 0 && (
            <>
              {' · '}
              <span className="text-neon-amber/80">
                {dates.length} scheduled
                {upcoming[0] &&
                  ` · next ${new Date(`${upcoming[0]}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}`}
              </span>
            </>
          )}
        </div>
      </Link>
      <button className="btn-ghost py-2 px-5 text-sm" onClick={() => onSchedule(w)}>Schedule</button>
    </div>
  );
}

export default function ClientProgram() {
  const { id: clientId } = useParams();
  const { user } = useAuth();
  const [program, setProgram] = useState(null);
  const [workouts, setWorkouts] = useState([]);
  const [schedules, setSchedules] = useState({}); // workout_id -> [iso dates]
  const [loadError, setLoadError] = useState('');
  const [addingWeeks, setAddingWeeks] = useState(4);
  const [addBusy, setAddBusy] = useState(false);
  const [scheduling, setScheduling] = useState(null); // workout being scheduled

  useEffect(() => {
    Promise.all([api.get(`/programs/client/${clientId}`), api.get('/workouts')])
      .then(([p, ws]) => {
        setProgram(p);
        setWorkouts(ws.filter((w) => w.assigned_to_client_id === clientId));
        const map = {};
        for (const s of p.scheduled) (map[s.workout_id] ||= []).push(s.date);
        setSchedules(map);
      })
      .catch((err) => setLoadError(err.message));
  }, [clientId]);

  if (user?.role !== 'trainer') return <Navigate to="/dashboard" replace />;
  if (loadError) {
    return (
      <Shell>
        <div className="card p-10 text-center text-neon-pink text-sm">{loadError}</div>
      </Shell>
    );
  }
  if (!program) return <SleekSpinner />;

  const coveredWeeks = program.phases.reduce((sum, p) => sum + (p.weeks || 0), 0);
  const weeksNum = Math.max(1, parseInt(addingWeeks, 10) || 4);
  const nextPhaseName = `Week ${coveredWeeks + 1}-${coveredWeeks + weeksNum}`;

  const addPhase = async () => {
    setAddBusy(true);
    try {
      const phase = await api.post(`/programs/${program.id}/phases`, { weeks: weeksNum });
      setProgram({ ...program, phases: [...program.phases, phase] });
      setAddingWeeks(4);
    } catch {
      /* leave the form untouched on failure */
    } finally {
      setAddBusy(false);
    }
  };

  const onScheduleSaved = (workoutId, dates) => {
    setSchedules((prev) => ({ ...prev, [workoutId]: dates }));
    setScheduling(null);
  };

  const unphased = workouts.filter(
    (w) => !w.phase_id || !program.phases.some((p) => p.id === w.phase_id)
  );

  return (
    <Shell>
      <Link to="/clients" className="text-white/40 hover:text-white text-sm transition-colors">← Clients</Link>
      <div className="flex items-start justify-between gap-4 mt-3 mb-10">
        <div>
          <h1 className="text-white text-3xl font-bold">{program.name}</h1>
          <p className="text-white/40 mt-1">
            Training program for {program.client_name} · {program.phases.length} phase{program.phases.length !== 1 && 's'} · {coveredWeeks} weeks
          </p>
        </div>
      </div>

      <div className="space-y-6">
        {program.phases.map((phase) => {
          const phaseWorkouts = workouts.filter((w) => w.phase_id === phase.id);
          return (
            <section key={phase.id} className="card p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                  <span className="text-white/25 text-xl">▤</span>
                  <div>
                    <h2 className="text-white font-semibold text-lg">{phase.name}</h2>
                    <div className="text-white/30 text-xs">{phase.weeks} week{phase.weeks !== 1 && 's'}</div>
                  </div>
                </div>
                <Link
                  to={`/workouts/new?client=${clientId}&phase=${phase.id}`}
                  className="btn-ghost py-2 px-5 text-sm"
                >
                  + Build workout
                </Link>
              </div>
              {phaseWorkouts.length === 0 ? (
                <p className="text-white/25 text-sm pl-9">No workouts in this phase yet.</p>
              ) : (
                <div className="space-y-2 pl-9">
                  {phaseWorkouts.map((w) => (
                    <WorkoutRow key={w.id} w={w} dates={schedules[w.id]} onSchedule={setScheduling} />
                  ))}
                </div>
              )}
            </section>
          );
        })}

        {/* Add phase */}
        <section className="card border-dashed border-white/15 p-6 flex flex-wrap items-end gap-4">
          <label className="block">
            <span className="block text-[11px] text-white/35 uppercase tracking-wider mb-1">Weeks in new phase</span>
            <input
              className="input py-2 px-3 w-24" type="number" min="1" max="52"
              value={addingWeeks}
              onChange={(e) => setAddingWeeks(e.target.value)}
            />
          </label>
          <button className="btn-ghost" onClick={addPhase} disabled={addBusy}>
            {addBusy ? 'Adding…' : `+ Add phase (${nextPhaseName})`}
          </button>
        </section>

        {/* Workouts assigned to the client but not filed in a phase */}
        {unphased.length > 0 && (
          <section className="card p-6">
            <h2 className="text-white/50 text-sm font-semibold uppercase tracking-wider mb-4">
              Other assigned workouts
            </h2>
            <div className="space-y-2">
              {unphased.map((w) => (
                <WorkoutRow key={w.id} w={w} dates={schedules[w.id]} onSchedule={setScheduling} />
              ))}
            </div>
          </section>
        )}
      </div>

      {scheduling && (
        <ScheduleModal
          workout={scheduling}
          initialDates={schedules[scheduling.id] || []}
          onSave={onScheduleSaved}
          onClose={() => setScheduling(null)}
        />
      )}
    </Shell>
  );
}
