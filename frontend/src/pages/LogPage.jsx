import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import Shell from '../components/Shell';
import { SleekSpinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

const iso = (y, m, d) =>
  `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

function Calendar({ markedDates }) {
  const now = new Date();
  const [view, setView] = useState({ y: now.getFullYear(), m: now.getMonth() });

  const todayIso = iso(now.getFullYear(), now.getMonth(), now.getDate());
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
          const trained = markedDates.has(dayIso);
          const isToday = dayIso === todayIso;
          return (
            <div key={day} className="flex items-center justify-center py-1">
              <span
                className={`w-9 h-9 flex items-center justify-center rounded-full text-sm transition-all duration-300 ${
                  trained
                    ? 'bg-gradient-to-br from-neon-pink to-neon-amber text-black font-bold shadow-glow'
                    : isToday
                      ? 'border border-neon-pink/60 text-white'
                      : 'text-white/50'
                }`}
              >
                {day}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function StatCard({ label, value, accent }) {
  return (
    <div className="card p-6 text-center">
      <div className={`text-4xl font-black ${accent ? 'bg-gradient-to-r from-neon-pink to-neon-amber bg-clip-text text-transparent' : 'text-white'}`}>
        {value}
      </div>
      <div className="text-white/40 text-sm mt-2 uppercase tracking-wider">{label}</div>
    </div>
  );
}

export default function LogPage() {
  const { user } = useAuth();
  const isTrainer = user?.role === 'trainer';
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get(`/logs/summary?tz_offset=${new Date().getTimezoneOffset()}`)
      .then(setData)
      .catch(() => setData({ total_workouts: 0, current_streak: 0, dates: [], entries: [] }));
  }, []);

  const markedDates = useMemo(() => new Set(data?.dates || []), [data]);

  if (!data) return <SleekSpinner />;

  return (
    <Shell>
      <h1 className="text-white text-3xl font-bold mb-8">{isTrainer ? 'Trainer log' : 'Training log'}</h1>

      <div className="grid grid-cols-2 gap-4 mb-8">
        <StatCard label={isTrainer ? 'Workouts built' : 'Total workouts'} value={data.total_workouts} />
        <StatCard label="Current streak" value={`${data.current_streak}🔥`} accent />
      </div>

      <div className="grid lg:grid-cols-2 gap-8">
        <section>
          <h2 className="text-white/50 text-sm font-semibold uppercase tracking-wider mb-4">Calendar</h2>
          <Calendar markedDates={markedDates} />
        </section>

        <section>
          <h2 className="text-white/50 text-sm font-semibold uppercase tracking-wider mb-4">
            {isTrainer ? 'Recent activity' : 'Past workouts'}
          </h2>
          {data.entries.length === 0 ? (
            <div className="card p-10 text-center text-white/30">
              {isTrainer
                ? 'No workouts built yet. Create one and it lands here.'
                : 'No workouts logged yet. Finish a workout and it lands here.'}
            </div>
          ) : (
            <div className="space-y-3">
              {data.entries.map((e) => {
                const d = new Date(e.completed_at);
                const inner = (
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-white font-semibold">{e.title}</div>
                      <div className="text-white/40 text-sm mt-1">
                        {isTrainer && 'Created · '}
                        {d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                        {' · '}
                        {d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
                      </div>
                    </div>
                    <span className="text-neon-amber">✓</span>
                  </div>
                );
                return e.workout_id ? (
                  <Link key={e.id} to={`/workouts/${e.workout_id}`} className="card-hover p-5 block">{inner}</Link>
                ) : (
                  <div key={e.id} className="card p-5">{inner}</div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </Shell>
  );
}
