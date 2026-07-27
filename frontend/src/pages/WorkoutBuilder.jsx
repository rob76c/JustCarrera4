import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import Shell from '../components/Shell';
import { Field, SleekSpinner } from '../components/ui';

const newUid = () =>
  (typeof crypto !== 'undefined' && crypto.randomUUID)
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);

// Animated preview for the handful of exercises in the workout being built…
const thumbOf = (ex) => ex?.gifUrls?.['360p'] || ex?.imageUrls?.['360p'] || null;
// …and the still frame for the long, scrollable library list.
const stillOf = (ex) => ex?.imageUrls?.['360p'] || ex?.gifUrls?.['360p'] || null;

/* Catalog entries imported without media fall back to an initial tile. */
function Thumb({ src, name, className }) {
  if (src) {
    return <img src={src} alt={name} className={`${className} object-cover bg-graphite`} draggable={false} loading="lazy" />;
  }
  return (
    <div className={`${className} bg-graphite flex items-center justify-center text-white/25 font-bold uppercase select-none`}>
      {name?.[0] || '?'}
    </div>
  );
}

// Per-set row. Rows are prefilled from the exercise-level goals and can be
// fine-tuned individually once the card is expanded.
const rowFrom = (it) => ({ reps: it.reps, weight: it.weight, time: it.timeSeconds, rest: it.rest });

// A catalog exercise dropped into the builder becomes an editable line item.
const itemFromCatalog = (ex) => {
  const base = {
    uid: newUid(),
    name: ex.name,
    catalogId: ex.exerciseId,
    thumb: thumbOf(ex),
    muscles: ex.targetMuscles || [],
    equipmentId: null,
    sets: 3,
    mode: 'reps', // 'reps' | 'time'
    reps: 10,
    weight: '',
    timeSeconds: 30,
    rest: 60,
    expanded: false,
  };
  return { ...base, rows: Array.from({ length: 3 }, () => rowFrom(base)) };
};

// A saved workout exercise (from GET /workouts/:id) back into a builder item.
const itemFromSaved = (ex, catalog) => {
  const cat = catalog.find((c) => c.exerciseId === ex.catalog_exercise_id);
  const first = ex.sets[0] || {};
  const base = {
    uid: newUid(),
    name: ex.name,
    catalogId: ex.catalog_exercise_id || null,
    thumb: cat ? thumbOf(cat) : null,
    muscles: cat?.targetMuscles || [],
    equipmentId: ex.equipment_id || null,
    sets: ex.sets.length || 3,
    mode: ex.mode === 'time' ? 'time' : 'reps',
    reps: first.target_reps ?? 10,
    weight: first.target_weight ?? '',
    timeSeconds: ex.target_time_seconds ?? first.target_time_seconds ?? 30,
    rest: ex.rest_seconds ?? first.rest_seconds ?? 60,
    expanded: false,
  };
  const rows = ex.sets.length
    ? ex.sets.map((s) => ({
        reps: s.target_reps ?? base.reps,
        weight: s.target_weight ?? '',
        time: s.target_time_seconds ?? base.timeSeconds,
        rest: s.rest_seconds ?? base.rest,
      }))
    : Array.from({ length: 3 }, () => rowFrom(base));
  return { ...base, rows };
};

const toInt = (v, fallback, min = 0) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) && n >= min ? n : fallback;
};

const toFloat = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : null;
};

// Exercise-level goal field -> the per-set row key it prefills.
const GOAL_TO_ROW_KEY = { reps: 'reps', weight: 'weight', timeSeconds: 'time', rest: 'rest' };

function ModeToggle({ mode, onChange }) {
  const cls = (active) =>
    `px-4 py-1.5 text-xs font-semibold transition-all duration-300 ${
      active
        ? 'bg-gradient-to-r from-neon-pink to-neon-amber text-black'
        : 'text-white/40 hover:text-white'
    }`;
  return (
    <div className="flex rounded-full border border-white/10 overflow-hidden self-end mb-0.5">
      <button type="button" className={cls(mode === 'reps')} onClick={() => onChange('reps')}>Reps</button>
      <button type="button" className={cls(mode === 'time')} onClick={() => onChange('time')}>Time</button>
    </div>
  );
}

/* Trainer-authored exercise. Artwork is generated later, in batches. */
function NewExerciseModal({ equipment, onCreated, onClose }) {
  const [name, setName] = useState('');
  const [equipmentQuery, setEquipmentQuery] = useState('');
  const [picked, setPicked] = useState(null);
  const [instructions, setInstructions] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const matches = useMemo(() => {
    const q = equipmentQuery.trim().toLowerCase();
    if (!q || picked === equipmentQuery) return [];
    return equipment.filter((e) => e.name.toLowerCase().includes(q)).slice(0, 8);
  }, [equipment, equipmentQuery, picked]);

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const r = await api.post('/exercises', {
        name: name.trim(),
        equipment: picked || equipmentQuery.trim() || null,
        instructions,
      });
      onCreated(r);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-6" onClick={onClose}>
      <div className="card p-6 w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-1">
          <h3 className="text-white font-semibold">Create exercise</h3>
          <button className="text-white/40 hover:text-white" onClick={onClose}>✕</button>
        </div>
        <p className="text-white/40 text-sm mb-5">Adds it to your exercise library.</p>

        <div className="space-y-4">
          <Field label="Exercise name">
            <input
              className="input" autoFocus placeholder="e.g. Landmine half-kneel press"
              value={name} onChange={(e) => setName(e.target.value)}
            />
          </Field>

          <div className="relative">
            <Field label="Equipment">
              <input
                className="input" placeholder="Search equipment…"
                value={equipmentQuery}
                onChange={(e) => { setEquipmentQuery(e.target.value); setPicked(null); }}
              />
            </Field>
            {matches.length > 0 && (
              <div className="absolute z-10 left-0 right-0 mt-1 card bg-graphite p-1 max-h-52 overflow-y-auto">
                {matches.map((e) => (
                  <button
                    key={e.id}
                    className="w-full text-left px-3 py-2 rounded-lg text-sm text-white/70 hover:text-white hover:bg-white/10 transition-colors"
                    onClick={() => { setPicked(e.name); setEquipmentQuery(e.name); }}
                  >
                    {e.name}
                    {e.category && <span className="text-white/25 text-xs"> · {e.category}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>

          <Field label="Instructions (one step per line)">
            <textarea
              className="input min-h-32 resize-y"
              placeholder={'Set the bar in a landmine sleeve.\nHalf-kneel facing the bar…'}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
            />
          </Field>
        </div>

        <div className="flex items-center justify-end gap-2 mt-6">
          <button className="btn-ghost py-2 text-sm" onClick={onClose}>Cancel</button>
          <button className="btn-primary py-2 text-sm" onClick={save} disabled={saving || !name.trim()}>
            {saving ? 'Creating…' : 'Create exercise'}
          </button>
        </div>
        {error && <p className="text-neon-pink text-sm mt-3">{error}</p>}
      </div>
    </div>
  );
}

function MiniField({ label, children }) {
  return (
    <label className="block">
      <span className="block text-[11px] text-white/35 uppercase tracking-wider mb-1">{label}</span>
      {children}
    </label>
  );
}

export default function WorkoutBuilder() {
  const navigate = useNavigate();
  const { id: editId } = useParams(); // present when editing an existing workout
  // Set when the builder is opened from a client's Training Program page.
  const [searchParams] = useSearchParams();
  const presetClient = searchParams.get('client') || '';
  const [phaseId, setPhaseId] = useState(searchParams.get('phase') || null);
  const [loading, setLoading] = useState(!!editId);
  const [title, setTitle] = useState('');
  const [assignTo, setAssignTo] = useState(presetClient);
  const [clients, setClients] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [equipment, setEquipment] = useState([]);
  const [creatingExercise, setCreatingExercise] = useState(false);
  const [mediaNotice, setMediaNotice] = useState('');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState([]);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Drag state: what is being dragged (ref — no re-render needed) and where
  // it would land (state — drives the insertion indicator).
  const dragRef = useRef(null);
  const [overIndex, setOverIndex] = useState(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    api.get('/users/clients').then(setClients).catch(() => {});
    api.get('/equipment').then(setEquipment).catch(() => {});
    if (!editId) {
      api.get('/exercises').then(setCatalog).catch(() => {});
      return;
    }
    // Edit mode: the catalog must be loaded before mapping saved exercises
    // back to items (thumbnails and muscle tags come from it).
    Promise.all([api.get('/exercises'), api.get(`/workouts/${editId}`)])
      .then(([cat, w]) => {
        setCatalog(cat);
        setTitle(w.title || '');
        setAssignTo(w.assigned_to_client_id || '');
        setPhaseId(w.phase_id || null);
        setItems(w.exercises.map((ex) => itemFromSaved(ex, cat)));
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [editId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter((ex) =>
      [ex.name, ...(ex.bodyParts || []), ...(ex.targetMuscles || []),
        ...(ex.secondaryMuscles || []), ...(ex.equipments || []), ex.difficulty || '']
        .join(' ').toLowerCase().includes(q)
    );
  }, [catalog, query]);

  const updateItem = (uid, fields) =>
    setItems((prev) => prev.map((it) => (it.uid === uid ? { ...it, ...fields } : it)));

  // Editing an exercise-level goal re-prefills that value across every set.
  const updateGoal = (uid, field, value) =>
    setItems((prev) => prev.map((it) => {
      if (it.uid !== uid) return it;
      const rowKey = GOAL_TO_ROW_KEY[field];
      return { ...it, [field]: value, rows: it.rows.map((r) => ({ ...r, [rowKey]: value })) };
    }));

  const updateSetsCount = (uid, raw) =>
    setItems((prev) => prev.map((it) => {
      if (it.uid !== uid) return it;
      const n = parseInt(raw, 10);
      let rows = it.rows;
      if (Number.isFinite(n) && n >= 1 && n <= 20) {
        rows = Array.from({ length: n }, (_, j) => it.rows[j] ?? rowFrom(it));
      }
      return { ...it, sets: raw, rows };
    }));

  const updateRow = (uid, j, fields) =>
    setItems((prev) => prev.map((it) =>
      it.uid === uid
        ? { ...it, rows: it.rows.map((r, idx) => (idx === j ? { ...r, ...fields } : r)) }
        : it
    ));

  const removeItem = (uid) => setItems((prev) => prev.filter((it) => it.uid !== uid));

  const clearDrag = () => {
    dragRef.current = null;
    setOverIndex(null);
    setDragging(false);
  };

  const startCatalogDrag = (e, ex) => {
    dragRef.current = { type: 'catalog', ex };
    e.dataTransfer.setData('text/plain', ex.name); // required by Firefox to start a drag
    e.dataTransfer.effectAllowed = 'copyMove';
    setDragging(true);
  };

  const startReorderDrag = (e, uid) => {
    dragRef.current = { type: 'reorder', uid };
    e.dataTransfer.setData('text/plain', uid);
    e.dataTransfer.effectAllowed = 'move';
    setDragging(true);
  };

  const dragOverCard = (e, i) => {
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    setOverIndex(e.clientY < r.top + r.height / 2 ? i : i + 1);
  };

  const dragOverZone = (e) => {
    e.preventDefault();
    if (items.length === 0) setOverIndex(0);
  };

  const leaveZone = (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) setOverIndex(null);
  };

  const drop = (e) => {
    e.preventDefault();
    const d = dragRef.current;
    if (!d) return clearDrag();
    const at = overIndex ?? items.length;
    setItems((prev) => {
      const next = [...prev];
      if (d.type === 'catalog') {
        next.splice(at, 0, itemFromCatalog(d.ex));
      } else {
        const from = next.findIndex((it) => it.uid === d.uid);
        if (from !== -1) {
          const [moved] = next.splice(from, 1);
          next.splice(at > from ? at - 1 : at, 0, moved);
        }
      }
      return next;
    });
    clearDrag();
  };

  const generate = async () => {
    if (!aiPrompt.trim()) return;
    setAiBusy(true);
    setError('');
    try {
      const data = await api.post('/ai/generate-workout', { prompt: aiPrompt });
      setTitle(data.title || title);
      setItems(
        (data.exercises || []).map((e) => {
          const match = catalog.find((c) => c.name.toLowerCase() === (e.name || '').toLowerCase());
          const sets = e.sets?.length ? e.sets : [{}, {}, {}];
          const base = {
            uid: newUid(),
            name: e.name || '',
            catalogId: match?.exerciseId || null,
            thumb: match ? thumbOf(match) : null,
            muscles: match?.targetMuscles || [],
            equipmentId: e.equipment_id || null,
            sets: sets.length,
            mode: 'reps',
            reps: sets[0]?.target_reps ?? 10,
            weight: sets[0]?.target_weight ?? '',
            timeSeconds: 30,
            rest: 60,
            expanded: false,
          };
          return {
            ...base,
            rows: sets.map((s) => ({
              reps: s.target_reps ?? base.reps,
              weight: s.target_weight ?? base.weight,
              time: base.timeSeconds,
              rest: base.rest,
            })),
          };
        })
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
      const payload = {
        title,
        assigned_to_client_id: assignTo || null,
        phase_id: phaseId || null,
        exercises: items.map((it, i) => {
          const repsGoal = toInt(it.reps, 10, 1);
          const timeGoal = toInt(it.timeSeconds, 30, 1);
          const restGoal = toInt(it.rest, 60, 0);
          return {
            sequence_order: i + 1,
            name: it.name,
            equipment_id: it.equipmentId || null,
            catalog_exercise_id: it.catalogId || null,
            mode: it.mode,
            target_time_seconds: it.mode === 'time' ? timeGoal : null,
            rest_seconds: restGoal,
            sets: it.rows.map((r, j) => ({
              set_number: j + 1,
              target_reps: it.mode === 'reps' ? toInt(r.reps, repsGoal, 1) : null,
              target_weight: it.mode === 'reps' ? toFloat(r.weight) : null,
              target_time_seconds: it.mode === 'time' ? toInt(r.time, timeGoal, 1) : null,
              rest_seconds: toInt(r.rest, restGoal, 0),
            })),
          };
        }),
      };
      const w = editId
        ? await api.put(`/workouts/${editId}`, payload)
        : await api.post('/workouts', payload);
      // Came from a Training Program page — go back to it.
      if (presetClient) navigate(`/clients/${presetClient}/program`);
      else navigate(`/workouts/${w.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const indicator = (
    <div className="h-1 rounded-full bg-gradient-to-r from-neon-pink to-neon-amber shadow-glow my-1" />
  );

  const setInput = (props) => <input className="input py-1.5 px-3 w-full" type="number" {...props} />;

  if (loading) return <SleekSpinner />;

  return (
    <Shell>
      <h1 className="text-white text-3xl font-bold mb-2">{editId ? 'Edit workout' : 'Build a workout'}</h1>
      <p className="text-white/40 mb-8">Drag exercises from the library on the right into your session.</p>

      <div className="grid lg:grid-cols-[1fr_360px] gap-8 items-start">
        {/* ---------- Left: workout builder ---------- */}
        <div>
          {/* AI engine */}
          <div className="card p-6 mb-6 border-neon-pink/20">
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

          <div className="grid md:grid-cols-2 gap-4 mb-6">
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

          {/* Drop zone */}
          <div
            className={`rounded-2xl transition-all duration-300 ${
              dragging ? 'outline outline-2 outline-dashed outline-neon-pink/40 outline-offset-4' : ''
            }`}
            onDragOver={dragOverZone}
            onDragLeave={leaveZone}
            onDrop={drop}
          >
            {items.length === 0 ? (
              <div className="card border-dashed border-white/15 p-14 text-center text-white/30">
                Drag an exercise here to start building
                <span className="lg:hidden"> — or tap + in the library below</span>.
              </div>
            ) : (
              <div>
                {items.map((it, i) => (
                  <div key={it.uid} onDragOver={(e) => dragOverCard(e, i)}>
                    {overIndex === i && indicator}
                    <div className="card p-4 mb-3">
                      <div className="flex items-start gap-3">
                        <span
                          className="text-white/25 hover:text-white cursor-grab active:cursor-grabbing text-xl leading-none pt-1 select-none"
                          title="Drag to reorder"
                          draggable
                          onDragStart={(e) => startReorderDrag(e, it.uid)}
                          onDragEnd={clearDrag}
                        >
                          ⠿
                        </span>
                        {/* Clicking the header expands per-set editing */}
                        <div
                          className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer group"
                          title={it.expanded ? 'Collapse sets' : 'Click to edit each set'}
                          onClick={() => updateItem(it.uid, { expanded: !it.expanded })}
                        >
                          <Thumb src={it.thumb} name={it.name} className="w-14 h-14 rounded-xl shrink-0" />
                          <div className="flex-1 min-w-0">
                            <div className="text-white font-semibold capitalize truncate group-hover:text-neon-amber transition-colors">
                              {it.name}
                            </div>
                            <div className="text-white/30 text-xs mt-0.5 capitalize">
                              {it.muscles.join(', ')}
                              {it.muscles.length > 0 && ' · '}
                              <span className="normal-case">{it.expanded ? 'collapse sets ▴' : 'edit sets ▾'}</span>
                            </div>
                          </div>
                        </div>
                        <button
                          className="text-white/20 hover:text-neon-pink transition-colors"
                          onClick={() => removeItem(it.uid)}
                          title="Remove exercise"
                        >
                          ✕
                        </button>
                      </div>

                      {/* Exercise-level goals — prefill every set below */}
                      <div className="flex flex-wrap items-end gap-3 mt-4 pl-8">
                        <MiniField label="Sets">
                          <input
                            className="input py-2 px-3 w-20" type="number" min="1" max="20"
                            value={it.sets}
                            onChange={(e) => updateSetsCount(it.uid, e.target.value)}
                          />
                        </MiniField>
                        <ModeToggle mode={it.mode} onChange={(mode) => updateItem(it.uid, { mode })} />
                        {it.mode === 'reps' ? (
                          <>
                            <MiniField label="Reps goal">
                              <input
                                className="input py-2 px-3 w-24" type="number" min="1"
                                value={it.reps}
                                onChange={(e) => updateGoal(it.uid, 'reps', e.target.value)}
                              />
                            </MiniField>
                            <MiniField label="Weight goal">
                              <input
                                className="input py-2 px-3 w-24" type="number" min="0" step="2.5" placeholder="—"
                                value={it.weight}
                                onChange={(e) => updateGoal(it.uid, 'weight', e.target.value)}
                              />
                            </MiniField>
                          </>
                        ) : (
                          <MiniField label="Time (sec)">
                            <input
                              className="input py-2 px-3 w-24" type="number" min="1"
                              value={it.timeSeconds}
                              onChange={(e) => updateGoal(it.uid, 'timeSeconds', e.target.value)}
                            />
                          </MiniField>
                        )}
                        <MiniField label="Rest (sec)">
                          <input
                            className="input py-2 px-3 w-24" type="number" min="0" step="5"
                            value={it.rest}
                            onChange={(e) => updateGoal(it.uid, 'rest', e.target.value)}
                          />
                        </MiniField>
                      </div>

                      {/* Expanded: fine-tune each set individually */}
                      {it.expanded && (
                        <div className="mt-4 pl-8">
                          <div className={`grid gap-2 items-center text-[11px] text-white/35 uppercase tracking-wider mb-2 ${
                            it.mode === 'reps' ? 'grid-cols-[3rem_1fr_1fr_1fr]' : 'grid-cols-[3rem_1fr_1fr]'
                          }`}>
                            <span>Set</span>
                            {it.mode === 'reps' ? (
                              <>
                                <span>Reps goal</span>
                                <span>Weight goal</span>
                              </>
                            ) : (
                              <span>Time (sec)</span>
                            )}
                            <span>Rest (sec)</span>
                          </div>
                          <div className="space-y-2">
                            {it.rows.map((r, j) => (
                              <div
                                key={j}
                                className={`grid gap-2 items-center ${
                                  it.mode === 'reps' ? 'grid-cols-[3rem_1fr_1fr_1fr]' : 'grid-cols-[3rem_1fr_1fr]'
                                }`}
                              >
                                <span className="text-white/30 text-sm">#{j + 1}</span>
                                {it.mode === 'reps' ? (
                                  <>
                                    {setInput({
                                      min: 1, value: r.reps,
                                      onChange: (e) => updateRow(it.uid, j, { reps: e.target.value }),
                                    })}
                                    {setInput({
                                      min: 0, step: 2.5, placeholder: '—', value: r.weight,
                                      onChange: (e) => updateRow(it.uid, j, { weight: e.target.value }),
                                    })}
                                  </>
                                ) : (
                                  setInput({
                                    min: 1, value: r.time,
                                    onChange: (e) => updateRow(it.uid, j, { time: e.target.value }),
                                  })
                                )}
                                {setInput({
                                  min: 0, step: 5, value: r.rest,
                                  onChange: (e) => updateRow(it.uid, j, { rest: e.target.value }),
                                })}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {overIndex === items.length && indicator}
              </div>
            )}
          </div>

          <div className="flex items-center gap-4 mt-6">
            <button className="btn-primary" onClick={save} disabled={saving || !title.trim() || items.length === 0}>
              {saving ? 'Saving…' : editId ? 'Save changes' : 'Save workout'}
            </button>
            {error && <span className="text-neon-pink text-sm">{error}</span>}
          </div>
        </div>

        {/* ---------- Right: exercise chooser ---------- */}
        <aside className="card p-5 lg:sticky lg:top-6">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-white font-semibold">Exercise library</h2>
            <button
              className="btn-ghost py-1.5 px-4 text-xs whitespace-nowrap"
              onClick={() => setCreatingExercise(true)}
            >
              + Create exercise
            </button>
          </div>
          {mediaNotice && <p className="text-neon-amber/80 text-xs mb-3">{mediaNotice}</p>}
          <input
            className="input py-2.5 mb-3"
            placeholder="Search name, muscle, equipment…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="text-white/25 text-xs mb-3">
            {filtered.length} exercise{filtered.length !== 1 && 's'} · drag into your workout
          </div>
          <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-1">
            {filtered.length === 0 && (
              <p className="text-white/30 text-sm py-6 text-center">No exercises match “{query}”.</p>
            )}
            {filtered.map((ex) => (
              <div
                key={ex.exerciseId}
                className="card bg-graphite/60 p-3 flex items-center gap-3 cursor-grab active:cursor-grabbing hover:border-white/20"
                draggable
                onDragStart={(e) => startCatalogDrag(e, ex)}
                onDragEnd={clearDrag}
              >
                <Thumb src={stillOf(ex)} name={ex.name} className="w-12 h-12 rounded-lg shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-white text-sm font-medium capitalize truncate">{ex.name}</div>
                  <div className="text-white/30 text-xs capitalize truncate">
                    {[...(ex.targetMuscles || []), ...(ex.equipments || [])].join(' · ')}
                  </div>
                </div>
                <button
                  className="text-white/30 hover:text-neon-amber transition-colors text-xl leading-none px-1"
                  title="Add to workout"
                  onClick={() => setItems((prev) => [...prev, itemFromCatalog(ex)])}
                >
                  +
                </button>
              </div>
            ))}
          </div>
        </aside>
      </div>

      {creatingExercise && (
        <NewExerciseModal
          equipment={equipment}
          onClose={() => setCreatingExercise(false)}
          onCreated={(r) => {
            setCatalog((prev) => [...prev, r.exercise].sort((a, b) => a.name.localeCompare(b.name)));
            setCreatingExercise(false);
            setQuery(r.exercise.name);
            setMediaNotice(
              r.mediaGenerationQueued
                ? 'Artwork is generating for the queued exercises.'
                : !r.mediaGenerationConfigured
                  ? 'Saved. Artwork generation is not configured yet.'
                  : `Saved. Artwork is generated once ${r.batchSize} exercises are waiting (${r.pendingMedia}/${r.batchSize}).`
            );
          }}
        />
      )}
    </Shell>
  );
}
