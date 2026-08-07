import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import Shell from '../components/Shell';
import { useAuth } from '../context/AuthContext';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

const iso = (y, m, d) =>
  `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/* Month calendar marking the days this client has workouts scheduled. */
function ScheduleCalendar({ byDate, todayIso, selected, onSelect }) {
  const today = new Date();
  const [view, setView] = useState({ y: today.getFullYear(), m: today.getMonth() });

  const daysInMonth = new Date(view.y, view.m + 1, 0).getDate();
  const firstWeekday = (new Date(view.y, view.m, 1).getDay() + 6) % 7; // Monday-first

  const shift = (delta) => {
    const d = new Date(view.y, view.m + delta, 1);
    setView({ y: d.getFullYear(), m: d.getMonth() });
  };

  return (
    <div className="card p-6">
      <div className="flex items-center justify-between mb-5">
        <button className="btn-ghost py-1.5 px-4 text-sm" onClick={() => shift(-1)}>←</button>
        <h3 className="text-white font-semibold">{MONTHS[view.m]} {view.y}</h3>
        <button className="btn-ghost py-1.5 px-4 text-sm" onClick={() => shift(1)}>→</button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((d) => (
          <div key={d} className="text-white/30 text-xs font-semibold uppercase tracking-wider py-2">{d}</div>
        ))}
        {Array.from({ length: firstWeekday }).map((_, i) => <div key={`pad-${i}`} />)}
        {Array.from({ length: daysInMonth }).map((_, i) => {
          const day = i + 1;
          const dayIso = iso(view.y, view.m, day);
          const items = byDate[dayIso] || [];
          const isToday = dayIso === todayIso;
          const isSelected = dayIso === selected;
          return (
            <div key={day} className="flex flex-col items-center py-1">
              <button
                type="button"
                onClick={() => onSelect(dayIso)}
                title={items.map((w) => w.title).join(', ') || undefined}
                className={`w-9 h-9 flex items-center justify-center rounded-full text-sm transition-all duration-300 ${
                  items.length
                    ? 'bg-gradient-to-br from-neon-pink to-neon-amber text-black font-bold shadow-glow'
                    : isSelected
                      ? 'bg-white/10 text-white'
                      : isToday
                        ? 'border border-neon-pink/60 text-white'
                        : 'text-white/50 hover:bg-white/5'
                } ${isSelected && items.length ? 'ring-2 ring-white/70' : ''}`}
              >
                {day}
              </button>
              <span className={`mt-1 h-1 w-1 rounded-full ${isToday ? 'bg-white/50' : 'bg-transparent'}`} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function WorkoutCard({ id, title, exercises }) {
  return (
    <Link to={`/workouts/${id}`} className="card-hover p-6 block">
      <div className="text-white font-semibold text-lg">{title}</div>
      {exercises && (
        <div className="text-white/40 text-sm mt-2">
          {exercises.length} exercise{exercises.length !== 1 && 's'} ·{' '}
          {exercises.reduce((n, e) => n + e.sets.length, 0)} sets
        </div>
      )}
    </Link>
  );
}

export default function ClientDashboard() {
  const { user } = useAuth();
  const [workouts, setWorkouts] = useState([]);
  const [schedule, setSchedule] = useState([]);
  const [selected, setSelected] = useState(null);
  const [scanResult, setScanResult] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const fileRef = useRef();

  const now = new Date();
  const todayIso = iso(now.getFullYear(), now.getMonth(), now.getDate());

  useEffect(() => {
    api.get('/workouts').then(setWorkouts).catch(() => {});
    api.get('/programs/my-schedule').then(setSchedule).catch(() => setSchedule([]));
  }, []);

  const byDate = useMemo(() => {
    const map = {};
    for (const s of schedule) (map[s.date] ||= []).push(s);
    return map;
  }, [schedule]);

  const workoutById = useMemo(
    () => Object.fromEntries(workouts.map((w) => [w.id, w])),
    [workouts]
  );

  const scan = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanning(true);
    setScanError('');
    setScanResult(null);
    try {
      const fd = new FormData();
      fd.append('photo', file);
      setScanResult(await api.upload('/vision/scan-equipment', fd));
    } catch (err) {
      setScanError(err.message);
    } finally {
      setScanning(false);
      e.target.value = '';
    }
  };

  const viewingIso = selected || todayIso;
  const viewingToday = viewingIso === todayIso;
  const listed = byDate[viewingIso] || [];
  const heading = viewingToday
    ? 'Assigned workouts today'
    : `Assigned workouts · ${new Date(`${viewingIso}T00:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}`;

  return (
    <Shell>
      <div className="flex items-center justify-between mb-10">
        <div>
          <h1 className="text-white text-3xl font-bold">Your training</h1>
          <p className="text-white/40 mt-1">Let's move, {user?.name?.split(' ')[0]}.</p>
        </div>
        <button className="btn-primary" onClick={() => fileRef.current?.click()} disabled={scanning}>
          {scanning ? 'Scanning…' : '📷 Scan a machine'}
        </button>
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={scan} />
      </div>

      {scanResult && (
        <div className="card p-6 mb-8 border-neon-amber/40">
          <h3 className="text-white font-semibold">
            {scanResult.match || scanResult.identified_as || 'Unknown machine'}
          </h3>
          <p className="text-white/40 text-sm mt-1">{scanResult.function}</p>
          <p className="text-sm mt-2">
            {scanResult.added_to_profile
              ? <span className="text-neon-amber">✓ Added to your equipment profile</span>
              : <span className="text-white/30">Not matched to our equipment database</span>}
          </p>
        </div>
      )}
      {scanError && <div className="card p-4 mb-8 text-neon-pink text-sm">{scanError}</div>}

      <div className="grid lg:grid-cols-2 gap-8 items-start">
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-white/50 text-sm font-semibold uppercase tracking-wider">Schedule</h2>
            {!viewingToday && (
              <button className="text-white/40 hover:text-white text-xs transition-colors" onClick={() => setSelected(null)}>
                Back to today
              </button>
            )}
          </div>
          <ScheduleCalendar byDate={byDate} todayIso={todayIso} selected={selected} onSelect={setSelected} />
        </section>

        <section>
          <h2 className="text-white/50 text-sm font-semibold uppercase tracking-wider mb-4">{heading}</h2>
          {listed.length === 0 ? (
            <div className="card p-10 text-center text-white/30">
              {viewingToday
                ? 'Nothing scheduled for today — enjoy the rest day.'
                : 'Nothing scheduled for this day.'}
            </div>
          ) : (
            <div className="space-y-4">
              {listed.map((s) => (
                <WorkoutCard
                  key={`${s.workout_id}-${s.date}`}
                  id={s.workout_id}
                  title={s.title}
                  exercises={workoutById[s.workout_id]?.exercises}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </Shell>
  );
}
