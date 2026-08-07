import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import Shell from '../components/Shell';
import { useAuth } from '../context/AuthContext';

const fmtWhen = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} · ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
};

const prettyGoal = (g) => String(g).replaceAll('_', ' ');

function FeedItem({ e }) {
  let icon, iconCls, body;
  if (e.type === 'workout_completed') {
    icon = '✓';
    iconCls = 'text-neon-amber';
    body = (
      <>
        <span className="text-white font-medium">{e.client_name}</span> completed “{e.workout_title}”
      </>
    );
  } else if (e.type === 'workout_assigned') {
    icon = '▦';
    iconCls = 'text-neon-pink/80';
    body = (
      <>
        <span className="text-white font-medium">{e.client_name}</span> was assigned “{e.workout_title}”
      </>
    );
  } else {
    // goals_set
    icon = '★';
    iconCls = 'text-white/50';
    body = (
      <>
        <span className="text-white font-medium">{e.client_name}</span> set goals:{' '}
        <span className="capitalize">{(e.goals || []).map(prettyGoal).join(', ')}</span>
      </>
    );
  }

  const inner = (
    <div className="flex items-start gap-3">
      <span className={`${iconCls} text-lg leading-none pt-0.5`}>{icon}</span>
      <div className="flex-1 min-w-0">
        <div className="text-white/70 text-sm">{body}</div>
        <div className="text-white/30 text-xs mt-1">{fmtWhen(e.at)}</div>
      </div>
    </div>
  );

  return e.workout_id ? (
    <Link to={`/workouts/${e.workout_id}`} className="card-hover p-4 block">{inner}</Link>
  ) : (
    <div className="card p-4">{inner}</div>
  );
}

export default function TrainerDashboard() {
  const { user } = useAuth();
  const [feed, setFeed] = useState(null);
  const [clients, setClients] = useState([]);

  useEffect(() => {
    api.get('/activity/feed').then(setFeed).catch(() => setFeed([]));
    api.get('/users/clients').then(setClients).catch(() => {});
  }, []);

  return (
    <Shell>
      <div className="flex items-center justify-between mb-10">
        <div>
          <h1 className="text-white text-3xl font-bold">Trainer HQ</h1>
          <p className="text-white/40 mt-1">Welcome back, {user?.name?.split(' ')[0]}.</p>
        </div>
        <Link to="/workouts/new" className="btn-primary">+ New workout</Link>
      </div>

      <div className="grid lg:grid-cols-3 gap-8">
        <section className="lg:col-span-2">
          <h2 className="text-white/50 text-sm font-semibold uppercase tracking-wider mb-4">Activity feed</h2>
          {feed === null ? (
            <div className="card p-10 flex justify-center">
              <div className="w-8 h-8 rounded-full border-2 border-white/10 border-t-neon-pink animate-spin" />
            </div>
          ) : feed.length === 0 ? (
            <div className="card p-10 text-center text-white/30">
              No activity yet. Assign a workout and client updates will land here.
            </div>
          ) : (
            <div className="space-y-3">
              {feed.map((e, i) => (
                <FeedItem key={`${e.type}-${e.workout_id || e.client_name}-${e.at}-${i}`} e={e} />
              ))}
            </div>
          )}
        </section>

        <section>
          <h2 className="text-white/50 text-sm font-semibold uppercase tracking-wider mb-4">Clients</h2>
          <div className="card p-5 space-y-3">
            {clients.length === 0 && <p className="text-white/30 text-sm">No clients registered yet.</p>}
            {clients.map((c) => (
              <div key={c.id} className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-neon-pink/40 to-neon-amber/40 flex items-center justify-center text-white text-sm font-bold">
                  {c.name[0]}
                </div>
                <div>
                  <div className="text-white text-sm font-medium">{c.name}</div>
                  <div className="text-white/30 text-xs">@{c.username}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </Shell>
  );
}
