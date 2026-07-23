import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api } from '../api/client';
import Shell from '../components/Shell';
import { SleekSpinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';

export default function TrainerWorkouts() {
  const { user } = useAuth();
  const [workouts, setWorkouts] = useState(null);

  useEffect(() => {
    api.get('/workouts').then(setWorkouts).catch(() => setWorkouts([]));
  }, []);

  // One row per distinct workout (grouped by title): per-client copies made
  // when assigning collapse into the original, tagged with how many
  // clients it's assigned to.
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
        return {
          rep: group.find((w) => !w.assigned_to_client_id) || oldestFirst[0],
          createdAt: oldestFirst[0]?.created_at, // when the workout was first built
          clientCount: new Set(group.map((w) => w.assigned_to_client_id).filter(Boolean)).size,
          ids: group.map((w) => w.id),
        };
      })
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [workouts]);

  if (user?.role !== 'trainer') return <Navigate to="/dashboard" replace />;
  if (!groups) return <SleekSpinner />;

  const remove = async (e, g) => {
    e.preventDefault();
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

  return (
    <Shell>
      <div className="flex items-center justify-between mb-10">
        <div>
          <h1 className="text-white text-3xl font-bold">Workouts</h1>
          <p className="text-white/40 mt-1">Every program you've ever built.</p>
        </div>
        <Link to="/workouts/new" className="btn-primary">+ Build workout</Link>
      </div>

      {groups.length === 0 ? (
        <div className="card p-14 text-center">
          <p className="text-white/30 mb-6">No workouts yet. Drag, drop, done — build your first program.</p>
          <Link to="/workouts/new" className="btn-primary">Build your first workout</Link>
        </div>
      ) : (
        <div className="space-y-3">
          {groups.map((g) => (
            <Link key={g.rep.id} to={`/workouts/${g.rep.id}`} className="card-hover p-5 flex items-center justify-between block">
              <div>
                <div className="text-white font-semibold">{g.rep.title}</div>
                <div className="text-white/40 text-sm mt-1">
                  {g.rep.exercises.length} exercise{g.rep.exercises.length !== 1 && 's'}
                  {g.clientCount > 0 ? (
                    <>
                      {' · '}
                      <span className="text-neon-amber/80">
                        assigned to {g.clientCount} client{g.clientCount !== 1 && 's'}
                      </span>
                    </>
                  ) : (
                    ' · unassigned'
                  )}
                  {g.createdAt && ` · ${new Date(g.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`}
                </div>
              </div>
              <div className="flex items-center gap-4">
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
          ))}
        </div>
      )}
    </Shell>
  );
}
