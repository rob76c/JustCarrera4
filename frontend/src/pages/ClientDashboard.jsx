import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import Shell from '../components/Shell';
import { useAuth } from '../context/AuthContext';

export default function ClientDashboard() {
  const { user } = useAuth();
  const [workouts, setWorkouts] = useState([]);
  const [scanResult, setScanResult] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const fileRef = useRef();

  useEffect(() => {
    api.get('/workouts').then(setWorkouts).catch(() => {});
  }, []);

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

      <h2 className="text-white/50 text-sm font-semibold uppercase tracking-wider mb-4">Assigned workouts</h2>
      {workouts.length === 0 ? (
        <div className="card p-10 text-center text-white/30">
          Nothing assigned yet — your trainer's next program will land here.
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {workouts.map((w) => (
            <Link key={w.id} to={`/workouts/${w.id}`} className="card-hover p-6 block">
              <div className="text-white font-semibold text-lg">{w.title}</div>
              <div className="text-white/40 text-sm mt-2">
                {w.exercises.length} exercise{w.exercises.length !== 1 && 's'} ·{' '}
                {w.exercises.reduce((n, e) => n + e.sets.length, 0)} sets
              </div>
            </Link>
          ))}
        </div>
      )}
    </Shell>
  );
}
