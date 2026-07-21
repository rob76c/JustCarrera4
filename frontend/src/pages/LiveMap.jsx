import { useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import Shell from '../components/Shell';

const PING_INTERVAL_MS = 30_000;

export default function LiveMap() {
  const [isLive, setIsLive] = useState(false);
  const [friends, setFriends] = useState([]);
  const [nearby, setNearby] = useState([]);
  const [addUsername, setAddUsername] = useState('');
  const [msg, setMsg] = useState('');
  const pingTimer = useRef(null);

  useEffect(() => {
    api.get('/locations/me').then((r) => setIsLive(r.is_live)).catch(() => {});
    api.get('/users/friends').then(setFriends).catch(() => {});
    return () => clearInterval(pingTimer.current);
  }, []);

  const getPosition = () =>
    new Promise((resolve, reject) =>
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
        () => reject(new Error('Location permission denied'))
      )
    );

  const refreshNearby = () =>
    api.get('/locations/nearby-friends').then((r) => setNearby(r.friends || [])).catch(() => {});

  const goLive = async () => {
    setMsg('');
    try {
      const pos = await getPosition();
      await api.post('/locations/go-live', pos);
      setIsLive(true);
      refreshNearby();
      pingTimer.current = setInterval(async () => {
        try {
          await api.post('/locations/ping', await getPosition());
          refreshNearby();
        } catch { /* skip a beat */ }
      }, PING_INTERVAL_MS);
    } catch (err) {
      setMsg(err.message);
    }
  };

  const ghost = async () => {
    clearInterval(pingTimer.current);
    await api.post('/locations/ghost');
    setIsLive(false);
    setNearby([]);
  };

  const addFriend = async (e) => {
    e.preventDefault();
    setMsg('');
    try {
      const r = await api.post('/users/friends', { username: addUsername });
      setFriends([...friends, r.friend]);
      setAddUsername('');
    } catch (err) {
      setMsg(err.message);
    }
  };

  return (
    <Shell>
      <div className="flex items-center justify-between mb-10">
        <div>
          <h1 className="text-white text-3xl font-bold">Live Map</h1>
          <p className="text-white/40 mt-1">
            {isLive ? 'You are live — friends within 500m can see you.' : 'Ghost Mode — you are invisible.'}
          </p>
        </div>
        {isLive ? (
          <button className="btn-ghost border-neon-pink/50 text-neon-pink" onClick={ghost}>Go ghost 👻</button>
        ) : (
          <button className="btn-primary shadow-glow" onClick={goLive}>Go live 🔴</button>
        )}
      </div>

      {msg && <div className="card p-4 mb-6 text-neon-pink text-sm">{msg}</div>}

      <div className="grid md:grid-cols-2 gap-8">
        <section>
          <h2 className="text-white/50 text-sm font-semibold uppercase tracking-wider mb-4">
            Training nearby {isLive && <span className="inline-block w-2 h-2 rounded-full bg-neon-pink animate-pulse ml-1" />}
          </h2>
          {!isLive ? (
            <div className="card p-10 text-center text-white/30">Go live to see who's training around you.</div>
          ) : nearby.length === 0 ? (
            <div className="card p-10 text-center text-white/30">No friends live within 500m right now.</div>
          ) : (
            <div className="space-y-3">
              {nearby.map((f) => (
                <div key={f.id} className="card p-5 flex items-center justify-between">
                  <div>
                    <div className="text-white font-semibold">{f.name}</div>
                    <div className="text-white/40 text-sm">@{f.username}</div>
                  </div>
                  <span className="text-neon-amber text-sm font-semibold">{f.distance_m}m away</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section>
          <h2 className="text-white/50 text-sm font-semibold uppercase tracking-wider mb-4">Your crew</h2>
          <form onSubmit={addFriend} className="flex gap-3 mb-4">
            <input className="input flex-1" placeholder="Add by username…"
              value={addUsername} onChange={(e) => setAddUsername(e.target.value)} />
            <button className="btn-ghost">Add</button>
          </form>
          <div className="card p-5 space-y-3">
            {friends.length === 0 && <p className="text-white/30 text-sm">No friends yet — add someone by username.</p>}
            {friends.map((f) => (
              <div key={f.id} className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-neon-pink/40 to-neon-amber/40 flex items-center justify-center text-white text-sm font-bold">
                  {f.name[0]}
                </div>
                <div>
                  <div className="text-white text-sm font-medium">{f.name}</div>
                  <div className="text-white/30 text-xs">@{f.username}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </Shell>
  );
}
