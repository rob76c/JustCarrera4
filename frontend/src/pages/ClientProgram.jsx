import { useEffect, useMemo, useRef, useState } from 'react';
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

function WorkoutRow({ w, dates, onSchedule, onDelete }) {
  const upcoming = useMemo(() => {
    const now = new Date();
    const today = iso(now.getFullYear(), now.getMonth(), now.getDate());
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
      <button
        className="text-white/20 hover:text-neon-pink transition-colors text-lg px-1"
        title="Delete workout"
        onClick={() => onDelete(w)}
      >
        ✕
      </button>
    </div>
  );
}

export default function ClientProgram() {
  const { id: clientId } = useParams();
  const { user } = useAuth();
  const [program, setProgram] = useState(null);
  const [allWorkouts, setAllWorkouts] = useState([]); // every workout the trainer ever built
  const [schedules, setSchedules] = useState({}); // workout_id -> [iso dates]
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [libQuery, setLibQuery] = useState('');
  const [addingWeeks, setAddingWeeks] = useState(4);
  const [addBusy, setAddBusy] = useState(false);
  const [scheduling, setScheduling] = useState(null); // workout being scheduled
  const dragWorkout = useRef(null); // library workout being dragged
  const [overPhase, setOverPhase] = useState(null);

  useEffect(() => {
    Promise.all([api.get(`/programs/client/${clientId}`), api.get('/workouts')])
      .then(([p, ws]) => {
        setProgram(p);
        setAllWorkouts(ws);
        const map = {};
        for (const s of p.scheduled) (map[s.workout_id] ||= []).push(s.date);
        setSchedules(map);
      })
      .catch((err) => setLoadError(err.message));
  }, [clientId]);

  const clientWorkouts = useMemo(
    () => allWorkouts.filter((w) => w.assigned_to_client_id === clientId),
    [allWorkouts, clientId]
  );

  // One card per distinct workout (grouped by title): the copies created by
  // assigning a workout to clients collapse into a single entry, tagged with
  // how many times it's been assigned to THIS client.
  const library = useMemo(() => {
    const groups = new Map();
    for (const w of allWorkouts) {
      const key = w.title.trim().toLowerCase();
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(w);
    }
    const q = libQuery.trim().toLowerCase();
    return [...groups.values()]
      .map((group) => ({
        // Drag a version not tied to this client so dropping assigns a fresh
        // copy; fall back to the client's own workout (dropping moves it).
        rep:
          group.find((w) => !w.assigned_to_client_id) ||
          group.find((w) => w.assigned_to_client_id !== clientId) ||
          group[0],
        assignedCount: group.filter((w) => w.assigned_to_client_id === clientId).length,
      }))
      .filter(({ rep }) =>
        !q || [rep.title, ...rep.exercises.map((e) => e.name)].join(' ').toLowerCase().includes(q)
      );
  }, [allWorkouts, libQuery, clientId]);

  const startDrag = (e, w) => {
    dragWorkout.current = w;
    e.dataTransfer.setData('text/plain', w.title); // required by Firefox to start a drag
    e.dataTransfer.effectAllowed = 'copyMove';
  };

  const endDrag = () => {
    dragWorkout.current = null;
    setOverPhase(null);
  };

  const deleteWorkout = async (w) => {
    if (!window.confirm(`Delete “${w.title}” from this program?`)) return;
    setNotice('');
    try {
      await api.del(`/workouts/${w.id}`);
      setAllWorkouts((prev) => prev.filter((x) => x.id !== w.id));
      setSchedules((prev) => {
        const next = { ...prev };
        delete next[w.id];
        return next;
      });
    } catch (err) {
      setNotice(err.message);
    }
  };

  // Order workouts inside a phase by their scheduled dates: soonest upcoming
  // first, then past-only ones (most recent first, oldest last), then
  // unscheduled ones.
  const now = new Date();
  const todayIso = iso(now.getFullYear(), now.getMonth(), now.getDate());
  const scheduleRank = (w) => {
    const dates = [...(schedules[w.id] || [])].sort();
    const upcoming = dates.find((d) => d >= todayIso);
    if (upcoming) return [0, upcoming];
    if (dates.length) return [1, dates[dates.length - 1]];
    return [2, ''];
  };
  const byScheduleDate = (a, b) => {
    const [ga, ka] = scheduleRank(a);
    const [gb, kb] = scheduleRank(b);
    if (ga !== gb) return ga - gb;
    if (ga === 0) return ka < kb ? -1 : ka > kb ? 1 : 0; // soonest first
    if (ga === 1) return ka > kb ? -1 : ka < kb ? 1 : 0; // oldest last
    return 0;
  };

  const dropOnPhase = async (phase) => {
    const w = dragWorkout.current;
    endDrag();
    if (!w) return;
    if (w.assigned_to_client_id === clientId && w.phase_id === phase.id) return; // already filed here
    setNotice('');
    try {
      const r = await api.post(`/programs/phases/${phase.id}/workouts`, { workout_id: w.id });
      setAllWorkouts(await api.get('/workouts'));
      setNotice(
        r.action === 'copied'
          ? `Added a copy of “${w.title}” to ${phase.name}.`
          : `Moved “${w.title}” to ${phase.name}.`
      );
    } catch (err) {
      setNotice(err.message);
    }
  };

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

  const unphased = clientWorkouts
    .filter((w) => !w.phase_id || !program.phases.some((p) => p.id === w.phase_id))
    .sort(byScheduleDate);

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

      <div className="grid lg:grid-cols-[1fr_340px] gap-8 items-start">
        <div className="space-y-6">
        {notice && <div className="card p-4 text-neon-amber text-sm">{notice}</div>}
        {program.phases.map((phase) => {
          const phaseWorkouts = clientWorkouts
            .filter((w) => w.phase_id === phase.id)
            .sort(byScheduleDate);
          return (
            <section
              key={phase.id}
              className={`card p-6 transition-all duration-200 ${
                overPhase === phase.id ? 'border-neon-pink/60 shadow-glow' : ''
              }`}
              onDragOver={(e) => { e.preventDefault(); setOverPhase(phase.id); }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOverPhase(null); }}
              onDrop={(e) => { e.preventDefault(); dropOnPhase(phase); }}
            >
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
                <p className="text-white/25 text-sm pl-9">
                  No workouts in this phase yet — drag one in from the library or build a new one.
                </p>
              ) : (
                <div className="space-y-2 pl-9">
                  {phaseWorkouts.map((w) => (
                    <WorkoutRow key={w.id} w={w} dates={schedules[w.id]} onSchedule={setScheduling} onDelete={deleteWorkout} />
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
                <WorkoutRow key={w.id} w={w} dates={schedules[w.id]} onSchedule={setScheduling} onDelete={deleteWorkout} />
              ))}
            </div>
          </section>
        )}
        </div>

        {/* ---------- Right: workout library ---------- */}
        <aside className="card p-5 lg:sticky lg:top-6">
          <h2 className="text-white font-semibold mb-1">Workout library</h2>
          <p className="text-white/30 text-xs mb-3">
            Each workout appears once — drag it into a phase to assign it to {program.client_name}.
          </p>
          <input
            className="input py-2.5 mb-3"
            placeholder="Search your workouts…"
            value={libQuery}
            onChange={(e) => setLibQuery(e.target.value)}
          />
          <div className="text-white/25 text-xs mb-3">
            {library.length} workout{library.length !== 1 && 's'}
          </div>
          <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-1">
            {library.length === 0 && (
              <p className="text-white/30 text-sm py-6 text-center">
                {allWorkouts.length === 0 ? 'No workouts built yet.' : `No workouts match “${libQuery}”.`}
              </p>
            )}
            {library.map(({ rep, assignedCount }) => (
              <div
                key={rep.id}
                className="card bg-graphite/60 p-3 cursor-grab active:cursor-grabbing hover:border-white/20"
                draggable
                onDragStart={(e) => startDrag(e, rep)}
                onDragEnd={endDrag}
              >
                <div className="text-white text-sm font-medium truncate">{rep.title}</div>
                <div className="text-white/30 text-xs mt-0.5">
                  {rep.exercises.length} exercise{rep.exercises.length !== 1 && 's'}
                  {' · '}
                  {assignedCount > 0 ? (
                    <span className="text-neon-amber/70">Assigned {assignedCount}×</span>
                  ) : (
                    'Unassigned'
                  )}
                </div>
              </div>
            ))}
          </div>
        </aside>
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
