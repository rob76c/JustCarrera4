import { useEffect, useState } from 'react';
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

  if (user?.role !== 'trainer') return <Navigate to="/dashboard" replace />;
  if (!workouts) return <SleekSpinner />;

  const remove = async (e, id) => {
    e.preventDefault();
    if (!window.confirm('Delete this workout?')) return;
    try {
      await api.del(`/workouts/${id}`);
      setWorkouts(workouts.filter((w) => w.id !== id));
    } catch {
      /* keep the list as-is if the delete fails */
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

      {workouts.length === 0 ? (
        <div className="card p-14 text-center">
          <p className="text-white/30 mb-6">No workouts yet. Drag, drop, done — build your first program.</p>
          <Link to="/workouts/new" className="btn-primary">Build your first workout</Link>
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
                  {w.created_at && ` · ${new Date(w.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`}
                </div>
              </div>
              <div className="flex items-center gap-4">
                <button
                  className="text-white/20 hover:text-neon-pink transition-colors text-lg"
                  title="Delete workout"
                  onClick={(e) => remove(e, w.id)}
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
