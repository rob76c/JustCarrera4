import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import Shell from '../components/Shell';
import { Field } from '../components/ui';

const emptySet = (n) => ({ set_number: n, target_reps: 10, target_weight: null });
const emptyExercise = (order) => ({ sequence_order: order, name: '', equipment_id: null, sets: [emptySet(1), emptySet(2), emptySet(3)] });

export default function WorkoutBuilder() {
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [exercises, setExercises] = useState([emptyExercise(1)]);
  const [clients, setClients] = useState([]);
  const [equipment, setEquipment] = useState([]);
  const [assignTo, setAssignTo] = useState('');
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get('/users/clients').then(setClients).catch(() => {});
    api.get('/equipment').then(setEquipment).catch(() => {});
  }, []);

  const updateExercise = (i, fields) =>
    setExercises(exercises.map((e, idx) => (idx === i ? { ...e, ...fields } : e)));

  const updateSet = (i, j, fields) =>
    updateExercise(i, { sets: exercises[i].sets.map((s, idx) => (idx === j ? { ...s, ...fields } : s)) });

  const generate = async () => {
    if (!aiPrompt.trim()) return;
    setAiBusy(true);
    setError('');
    try {
      const data = await api.post('/ai/generate-workout', { prompt: aiPrompt });
      setTitle(data.title || title);
      setExercises(
        (data.exercises || []).map((e, i) => ({
          sequence_order: e.sequence_order ?? i + 1,
          name: e.name || '',
          equipment_id: e.equipment_id || null,
          sets: (e.sets || []).map((s, j) => ({
            set_number: s.set_number ?? j + 1,
            target_reps: s.target_reps ?? null,
            target_weight: s.target_weight ?? null,
          })),
        }))
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setAiBusy(false);
    }
  };

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const w = await api.post('/workouts', {
        title,
        assigned_to_client_id: assignTo || null,
        exercises: exercises
          .filter((e) => e.name.trim())
          .map((e, i) => ({ ...e, sequence_order: i + 1 })),
      });
      navigate(`/workouts/${w.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Shell>
      <h1 className="text-white text-3xl font-bold mb-8">Build a workout</h1>

      {/* AI engine */}
      <div className="card p-6 mb-8 border-neon-pink/20">
        <h2 className="text-white font-semibold mb-3">
          <span className="bg-gradient-to-r from-neon-pink to-neon-amber bg-clip-text text-transparent">AI Engine</span>
          {' '}— describe the session
        </h2>
        <div className="flex gap-3">
          <input
            className="input flex-1"
            placeholder='e.g. "High-volume leg day for an intermediate client focusing on quads"'
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && generate()}
          />
          <button className="btn-primary whitespace-nowrap" onClick={generate} disabled={aiBusy}>
            {aiBusy ? 'Generating…' : 'Generate'}
          </button>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4 mb-8">
        <Field label="Workout title">
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Leg Day — Week 1" />
        </Field>
        <Field label="Assign to client (optional)">
          <select className="input" value={assignTo} onChange={(e) => setAssignTo(e.target.value)}>
            <option value="">Unassigned</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name} (@{c.username})</option>)}
          </select>
        </Field>
      </div>

      <div className="space-y-6">
        {exercises.map((ex, i) => (
          <div key={i} className="card p-6">
            <div className="flex gap-3 mb-4">
              <span className="text-white/20 font-bold text-xl w-8 pt-2.5">{i + 1}</span>
              <input
                className="input flex-1" placeholder="Exercise name"
                value={ex.name} onChange={(e) => updateExercise(i, { name: e.target.value })}
              />
              <select
                className="input w-64"
                value={ex.equipment_id || ''}
                onChange={(e) => updateExercise(i, { equipment_id: e.target.value || null })}
              >
                <option value="">No equipment / bodyweight</option>
                {equipment.filter((eq) => !eq.is_alternative).map((eq) => (
                  <option key={eq.id} value={eq.id}>{eq.name}</option>
                ))}
              </select>
              <button className="btn-ghost px-4" onClick={() => setExercises(exercises.filter((_, idx) => idx !== i))}>✕</button>
            </div>
            <div className="space-y-2 pl-11">
              {ex.sets.map((s, j) => (
                <div key={j} className="flex items-center gap-3 text-sm">
                  <span className="text-white/30 w-12">Set {s.set_number}</span>
                  <input
                    className="input py-2 w-28" type="number" placeholder="Reps"
                    value={s.target_reps ?? ''} onChange={(e) => updateSet(i, j, { target_reps: e.target.value ? Number(e.target.value) : null })}
                  />
                  <input
                    className="input py-2 w-28" type="number" placeholder="Weight"
                    value={s.target_weight ?? ''} onChange={(e) => updateSet(i, j, { target_weight: e.target.value ? Number(e.target.value) : null })}
                  />
                  <button className="text-white/20 hover:text-neon-pink transition-colors"
                    onClick={() => updateExercise(i, { sets: ex.sets.filter((_, idx) => idx !== j).map((ss, idx) => ({ ...ss, set_number: idx + 1 })) })}>
                    ✕
                  </button>
                </div>
              ))}
              <button className="text-white/40 hover:text-white text-sm transition-colors"
                onClick={() => updateExercise(i, { sets: [...ex.sets, emptySet(ex.sets.length + 1)] })}>
                + Add set
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-4 mt-8">
        <button className="btn-ghost" onClick={() => setExercises([...exercises, emptyExercise(exercises.length + 1)])}>
          + Add exercise
        </button>
        <button className="btn-primary" onClick={save} disabled={saving || !title.trim()}>
          {saving ? 'Saving…' : 'Save workout'}
        </button>
        {error && <span className="text-neon-pink text-sm">{error}</span>}
      </div>
    </Shell>
  );
}
