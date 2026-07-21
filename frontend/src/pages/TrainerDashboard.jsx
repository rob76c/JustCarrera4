import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import Shell from '../components/Shell';
import { useAuth } from '../context/AuthContext';

export default function TrainerDashboard() {
  const { user } = useAuth();
  const [workouts, setWorkouts] = useState([]);
  const [clients, setClients] = useState([]);

  useEffect(() => {
    api.get('/workouts').then(setWorkouts).catch(() => {});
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
          <h2 className="text-white/50 text-sm font-semibold uppercase tracking-wider mb-4">Your programs</h2>
          {workouts.length === 0 ? (
            <div className="card p-10 text-center text-white/30">
              No workouts yet. Build one manually or let the AI engine draft it.
            </div>
          ) : (
            <div className="space-y-3">
              {workouts.map((w) => (
                <Link key={w.id} to={`/workouts/${w.id}`} className="card-hover p-5 flex items-center justify-between block">
                  <div>
                    <div className="text-white font-semibold">{w.title}</div>
                    <div className="text-white/40 text-sm mt-1">
                      {w.exercises.length} exercise{w.exercises.length !== 1 && 's'}
                      {w.assigned_to_client_id ? ' · assigned' : ' · unassigned'}
                    </div>
                  </div>
                  <span className="text-white/20">→</span>
                </Link>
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
