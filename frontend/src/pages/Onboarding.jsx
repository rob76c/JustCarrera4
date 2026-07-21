import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import Logo from '../components/Logo';
import { Chip, Field, SelectCard, SleekSpinner } from '../components/ui';

const GOALS = ['Lift heavier', 'Build muscle mass', 'Get leaned and defined', 'Lose weight', 'Become more consistent'];
const HABITS = [
  "I've never had a consistent routine",
  "I'm returning from a break in consistency",
  'I struggle with consistency',
  'No problem! I train consistently',
];
const EXPERIENCE = ['I am brand new to strength training', 'Less than 1 year', '1-2 years', '2-4 years', '4+ years'];
const LOCATIONS = ['Large Commercial Gym', 'Small Gym', 'Garage Gym', 'At Home', 'Without Equipment', 'Custom'];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const ATTRIBUTION = ['Instagram', 'Facebook', 'ChatGPT or another AI', 'YouTube', 'TikTok', 'Other'];

export default function Onboarding() {
  const { user, loading, refresh } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [equipmentList, setEquipmentList] = useState([]);
  const [gymQuery, setGymQuery] = useState('');
  const [gymSuggestions, setGymSuggestions] = useState([]);

  const [answers, setAnswers] = useState({
    goals: [], fitness_habits: null, fitness_experience: null,
    workout_location_type: null, gym_place: null, equipment_ids: [],
    schedule_mode: 'days_per_week', days_per_week: 3, specific_days: [],
    date_of_birth: '', gender: '', height_cm: '', weight_kg: '',
    height_unit: 'cm', weight_unit: 'kg', attribution: null,
  });

  useEffect(() => {
    if (!loading && !user) navigate('/login');
    if (!loading && user?.role === 'trainer') navigate('/dashboard');
    if (!loading && user?.onboarding_complete) navigate('/dashboard');
  }, [loading, user]);

  useEffect(() => {
    api.get('/equipment').then(setEquipmentList).catch(() => {});
  }, []);

  // Gym autocomplete — proxied through backend when Maps key configured;
  // free-text fallback otherwise.
  useEffect(() => {
    if (!gymQuery.trim()) return setGymSuggestions([]);
    const t = setTimeout(() => {
      setGymSuggestions([{ name: gymQuery.trim(), address: 'Set as my gym' }]);
    }, 250);
    return () => clearTimeout(t);
  }, [gymQuery]);

  const patch = (fields) => setAnswers((a) => ({ ...a, ...fields }));
  const toggleIn = (key, value) =>
    patch({ [key]: answers[key].includes(value) ? answers[key].filter((v) => v !== value) : [...answers[key], value] });

  const equipmentByCategory = useMemo(() => {
    const grouped = {};
    equipmentList.filter((e) => !e.is_alternative).forEach((e) => {
      (grouped[e.category || 'Other'] ||= []).push(e);
    });
    return grouped;
  }, [equipmentList]);

  const toCm = (v) => (answers.height_unit === 'in' ? Number(v) * 2.54 : Number(v));
  const toKg = (v) => (answers.weight_unit === 'lbs' ? Number(v) * 0.4536 : Number(v));

  const stepValid = [
    answers.goals.length > 0,
    !!answers.fitness_habits,
    !!answers.fitness_experience,
    !!answers.workout_location_type,
    true, // gym selection optional
    true, // equipment fine-tune optional
    answers.schedule_mode === 'days_per_week' ? answers.days_per_week >= 1 : answers.specific_days.length > 0,
    !!answers.date_of_birth && !!answers.gender && !!answers.height_cm && !!answers.weight_kg,
    !!answers.attribution,
  ][step];

  const next = async () => {
    setBusy(true);
    try {
      const last = step === 8;
      await api.patch('/onboarding/profile', {
        goals: answers.goals,
        fitness_habits: answers.fitness_habits,
        fitness_experience: answers.fitness_experience,
        workout_location_type: answers.workout_location_type,
        gym_place: answers.gym_place,
        equipment_ids: answers.equipment_ids,
        schedule_mode: answers.schedule_mode,
        days_per_week: answers.schedule_mode === 'days_per_week' ? answers.days_per_week : null,
        specific_days: answers.specific_days,
        date_of_birth: answers.date_of_birth || null,
        gender: answers.gender || null,
        height_cm: answers.height_cm ? toCm(answers.height_cm) : null,
        weight_kg: answers.weight_kg ? toKg(answers.weight_kg) : null,
        attribution: answers.attribution,
        complete: last,
      });
      if (last) {
        await refresh();
        navigate('/dashboard');
      } else {
        setStep(step + 1);
      }
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <SleekSpinner />;

  const screens = [
    { title: 'What are your goals?', body: (
      <div className="flex flex-wrap gap-3">
        {GOALS.map((g) => (
          <Chip key={g} active={answers.goals.includes(g)} onClick={() => toggleIn('goals', g)}>{g}</Chip>
        ))}
      </div>
    )},
    { title: 'How consistent are you?', body: (
      <div className="space-y-3">
        {HABITS.map((h) => (
          <SelectCard key={h} title={h} active={answers.fitness_habits === h} onClick={() => patch({ fitness_habits: h })} />
        ))}
      </div>
    )},
    { title: 'How much experience do you have?', body: (
      <div className="space-y-3">
        {EXPERIENCE.map((x) => (
          <SelectCard key={x} title={x} active={answers.fitness_experience === x} onClick={() => patch({ fitness_experience: x })} />
        ))}
      </div>
    )},
    { title: 'Where do you usually workout?', body: (
      <div className="grid grid-cols-2 gap-3">
        {LOCATIONS.map((l) => (
          <SelectCard key={l} title={l} active={answers.workout_location_type === l} onClick={() => patch({ workout_location_type: l })} />
        ))}
      </div>
    )},
    { title: 'Gym selection', body: (
      <div className="space-y-4">
        <input
          className="input" placeholder="Search for your gym…"
          value={gymQuery} onChange={(e) => setGymQuery(e.target.value)}
        />
        {answers.gym_place && (
          <div className="card p-4 border-neon-pink/50 text-white">{answers.gym_place.name}</div>
        )}
        {gymSuggestions.map((s, i) => (
          <SelectCard
            key={i} title={s.name} subtitle={s.address}
            active={answers.gym_place?.name === s.name}
            onClick={() => { patch({ gym_place: s }); setGymSuggestions([]); setGymQuery(''); }}
          />
        ))}
        <p className="text-white/30 text-sm">Optional — you can skip this and set it later.</p>
      </div>
    )},
    { title: 'Fine-tune your equipment', body: (
      <div className="space-y-6 max-h-[50vh] overflow-y-auto pr-2">
        {Object.entries(equipmentByCategory).map(([cat, items]) => (
          <div key={cat}>
            <h3 className="text-white/50 text-sm font-semibold uppercase tracking-wider mb-3">{cat}</h3>
            <div className="flex flex-wrap gap-2">
              {items.map((e) => (
                <Chip key={e.id} active={answers.equipment_ids.includes(e.id)} onClick={() => toggleIn('equipment_ids', e.id)}>
                  {e.name}
                </Chip>
              ))}
            </div>
          </div>
        ))}
      </div>
    )},
    { title: 'Set your workout schedule', body: (
      <div className="space-y-6">
        <div className="flex gap-3">
          <Chip active={answers.schedule_mode === 'days_per_week'} onClick={() => patch({ schedule_mode: 'days_per_week' })}>Days per week</Chip>
          <Chip active={answers.schedule_mode === 'specific_days'} onClick={() => patch({ schedule_mode: 'specific_days' })}>Specific days</Chip>
        </div>
        {answers.schedule_mode === 'days_per_week' ? (
          <select className="input" value={answers.days_per_week} onChange={(e) => patch({ days_per_week: Number(e.target.value) })}>
            {[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n} day{n > 1 ? 's' : ''} per week</option>)}
          </select>
        ) : (
          <div className="grid grid-cols-4 gap-2">
            {DAYS.map((d) => (
              <Chip key={d} active={answers.specific_days.includes(d)} onClick={() => toggleIn('specific_days', d)}>{d}</Chip>
            ))}
          </div>
        )}
      </div>
    )},
    { title: 'Body statistics', body: (
      <div className="grid grid-cols-2 gap-4">
        <Field label="Date of birth">
          <input className="input" type="date" value={answers.date_of_birth} onChange={(e) => patch({ date_of_birth: e.target.value })} />
        </Field>
        <Field label="Gender">
          <select className="input" value={answers.gender} onChange={(e) => patch({ gender: e.target.value })}>
            <option value="">Select…</option>
            <option>Male</option><option>Female</option><option>Non-binary</option><option>Prefer not to say</option>
          </select>
        </Field>
        <Field label={`Height (${answers.height_unit})`}>
          <div className="flex gap-2">
            <input className="input" type="number" min="1" value={answers.height_cm} onChange={(e) => patch({ height_cm: e.target.value })} />
            <button type="button" className="btn-ghost px-4"
              onClick={() => patch({ height_unit: answers.height_unit === 'cm' ? 'in' : 'cm' })}>
              {answers.height_unit === 'cm' ? 'in' : 'cm'}
            </button>
          </div>
        </Field>
        <Field label={`Weight (${answers.weight_unit})`}>
          <div className="flex gap-2">
            <input className="input" type="number" min="1" value={answers.weight_kg} onChange={(e) => patch({ weight_kg: e.target.value })} />
            <button type="button" className="btn-ghost px-4"
              onClick={() => patch({ weight_unit: answers.weight_unit === 'kg' ? 'lbs' : 'kg' })}>
              {answers.weight_unit === 'kg' ? 'lbs' : 'kg'}
            </button>
          </div>
        </Field>
      </div>
    )},
    { title: 'How did you hear about us?', body: (
      <div className="grid grid-cols-2 gap-3">
        {ATTRIBUTION.map((a) => (
          <SelectCard key={a} title={a} active={answers.attribution === a} onClick={() => patch({ attribution: a })} />
        ))}
      </div>
    )},
  ];

  return (
    <div className="min-h-screen bg-void px-6 py-10">
      <div className="max-w-xl mx-auto">
        <div className="flex justify-center mb-8"><Logo size={32} /></div>

        {/* progress bar */}
        <div className="h-1 bg-white/5 rounded-full mb-10 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-neon-pink to-neon-amber transition-all duration-500 ease-out"
            style={{ width: `${((step + 1) / screens.length) * 100}%` }}
          />
        </div>

        <p className="text-white/30 text-sm mb-2">Step {step + 1} of {screens.length}</p>
        <h1 className="text-white text-3xl font-bold mb-8">{screens[step].title}</h1>
        {screens[step].body}

        <div className="flex justify-between mt-12">
          <button className="btn-ghost" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0 || busy}>
            Back
          </button>
          <button className="btn-primary" onClick={next} disabled={!stepValid || busy}>
            {busy ? 'Saving…' : step === screens.length - 1 ? 'Finish' : 'Continue'}
          </button>
        </div>
      </div>
    </div>
  );
}
