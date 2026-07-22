import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client';
import Shell from '../components/Shell';
import { SleekSpinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';

function ShortPlayer({ exerciseName, onClose }) {
  const [video, setVideo] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get(`/youtube/exercise-short?exercise_name=${encodeURIComponent(exerciseName)}`)
      .then(setVideo)
      .catch((e) => setError(e.message));
  }, [exerciseName]);

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-6" onClick={onClose}>
      <div className="card p-4 w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3 px-1">
          <h3 className="text-white font-semibold text-sm">How to: {exerciseName}</h3>
          <button className="text-white/40 hover:text-white" onClick={onClose}>✕</button>
        </div>
        {error && <p className="text-white/40 text-sm p-6 text-center">{error}</p>}
        {!video && !error && <div className="aspect-[9/16] flex items-center justify-center"><div className="w-8 h-8 rounded-full border-2 border-white/10 border-t-neon-pink animate-spin" /></div>}
        {video && (
          <iframe
            className="w-full aspect-[9/16] rounded-xl"
            src={`${video.embed_url}?autoplay=1&rel=0`}
            title={video.title}
            allow="autoplay; encrypted-media"
            allowFullScreen
          />
        )}
      </div>
    </div>
  );
}

export default function WorkoutDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [workout, setWorkout] = useState(null);
  const [playing, setPlaying] = useState(null);
  const [notice, setNotice] = useState('');
  const [finishing, setFinishing] = useState(false);

  const load = () => api.get(`/workouts/${id}`).then(setWorkout).catch(() => {});
  useEffect(() => { load(); }, [id]);

  const logSet = async (setId, field, value) => {
    await api.patch(`/workouts/sets/${setId}`, { [field]: value === '' ? null : Number(value) });
  };

  const swap = async (exerciseId) => {
    setNotice('');
    try {
      const r = await api.post(`/workouts/exercises/${exerciseId}/swap`);
      setNotice(`Machine occupied → swapped to ${r.swapped_to.name}`);
      load();
    } catch (err) {
      setNotice(err.message);
    }
  };

  const finish = async () => {
    setFinishing(true);
    try {
      await api.post('/logs', { workout_id: id });
      navigate('/log');
    } catch (err) {
      setNotice(err.message);
      setFinishing(false);
    }
  };

  if (!workout) return <SleekSpinner />;

  return (
    <Shell>
      <div className="flex items-start justify-between gap-4 mb-8">
        <div>
          <h1 className="text-white text-3xl font-bold mb-2">{workout.title}</h1>
          <p className="text-white/40">{workout.exercises.length} exercises</p>
        </div>
        {user?.role === 'trainer' && (
          <Link to={`/workouts/${id}/edit`} className="btn-ghost text-sm py-2 whitespace-nowrap">
            ✎ Edit workout
          </Link>
        )}
      </div>
      {notice && <div className="card p-4 mb-6 text-neon-amber text-sm">{notice}</div>}

      <div className="space-y-4">
        {workout.exercises.map((ex) => (
          <div key={ex.id} className="card p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-4">
                <span className="text-white/20 font-bold text-xl">{ex.sequence_order}</span>
                <div>
                  <h2 className="text-white font-semibold text-lg capitalize">{ex.name}</h2>
                  <div className="text-white/40 text-sm">
                    {ex.sets.length} set{ex.sets.length !== 1 && 's'}
                    {' × '}
                    {ex.mode === 'time'
                      ? `${ex.target_time_seconds ?? '—'}s`
                      : `${ex.sets[0]?.target_reps ?? '—'} reps`}
                    {ex.rest_seconds != null && ` · ${ex.rest_seconds}s rest`}
                  </div>
                </div>
              </div>
              <div className="flex gap-2">
                <button className="btn-ghost text-sm py-2" onClick={() => setPlaying(ex.name)}>▶ Guide</button>
                {user?.role === 'client' && ex.equipment_id && (
                  <button className="btn-ghost text-sm py-2" onClick={() => swap(ex.id)}>Machine occupied?</button>
                )}
              </div>
            </div>
            <div className="pl-10 space-y-2">
              <div className="grid grid-cols-[3rem_6rem_6rem_5rem_6rem_6rem] gap-3 text-xs text-white/30 uppercase tracking-wider">
                <span />
                <span>{ex.mode === 'time' ? 'Target time' : 'Target reps'}</span>
                <span>Target wt</span>
                <span>Rest</span>
                <span>Done reps</span>
                <span>Done wt</span>
              </div>
              {ex.sets.map((s) => (
                <div key={s.id} className="grid grid-cols-[3rem_6rem_6rem_5rem_6rem_6rem] gap-3 items-center text-sm">
                  <span className="text-white/30">#{s.set_number}</span>
                  <span className="text-white/60">
                    {ex.mode === 'time'
                      ? (s.target_time_seconds != null ? `${s.target_time_seconds}s` : '—')
                      : (s.target_reps ?? '—')}
                  </span>
                  <span className="text-white/60">{s.target_weight ?? '—'}</span>
                  <span className="text-white/60">{s.rest_seconds != null ? `${s.rest_seconds}s` : '—'}</span>
                  <input className="input py-1.5 px-3" type="number" defaultValue={s.logged_reps ?? ''}
                    onBlur={(e) => logSet(s.id, 'logged_reps', e.target.value)} />
                  <input className="input py-1.5 px-3" type="number" defaultValue={s.logged_weight ?? ''}
                    onBlur={(e) => logSet(s.id, 'logged_weight', e.target.value)} />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-10 flex justify-center">
        {user?.role === 'trainer' ? (
          <button className="btn-primary px-12 py-4 text-lg shadow-glow" onClick={() => navigate('/log')}>
            Go to Trainer Log
          </button>
        ) : (
          <button className="btn-primary px-12 py-4 text-lg shadow-glow" onClick={finish} disabled={finishing}>
            {finishing ? 'Logging…' : '✓ Finish workout'}
          </button>
        )}
      </div>

      {playing && <ShortPlayer exerciseName={playing} onClose={() => setPlaying(null)} />}
    </Shell>
  );
}
