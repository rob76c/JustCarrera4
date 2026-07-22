import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Logo from './Logo';

// Trainers manage programs from a Workouts tab; only clients get a Log tab.
const CLIENT_TABS = [
  { to: '/dashboard', label: 'Home', icon: '⌂' },
  { to: '/live', label: 'Live', icon: '◉' },
  { to: '/log', label: 'Log', icon: '▤' },
];

const TRAINER_TABS = [
  { to: '/dashboard', label: 'Home', icon: '⌂' },
  { to: '/live', label: 'Live', icon: '◉' },
  { to: '/workouts', label: 'Workouts', icon: '▦' },
  { to: '/clients', label: 'Clients', icon: '⚇' },
];

export default function Shell({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const tabs = user?.role === 'trainer' ? TRAINER_TABS : CLIENT_TABS;

  return (
    <div className="min-h-screen bg-void">
      <header className="border-b border-white/5">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link to="/dashboard"><Logo size={30} /></Link>
          <nav className="flex items-center gap-2">
            <span className="text-white/30 text-sm px-3 hidden sm:inline">@{user?.username}</span>
            <button
              className="btn-ghost text-sm py-2"
              onClick={async () => { await logout(); navigate('/'); }}
            >
              Sign out
            </button>
          </nav>
        </div>
      </header>

      {/* pb clears the fixed bottom tab bar */}
      <main className="max-w-6xl mx-auto px-6 py-10 pb-28">{children}</main>

      {/* Bottom tab bar */}
      <nav className="fixed bottom-0 inset-x-0 z-40 bg-obsidian/90 backdrop-blur-md border-t border-white/10">
        <div className={`max-w-md mx-auto grid ${tabs.length === 4 ? 'grid-cols-4' : 'grid-cols-3'}`}>
          {tabs.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 py-3 transition-all duration-300 ease-out ${
                  isActive ? 'text-white' : 'text-white/35 hover:text-white/70'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`text-xl leading-none ${
                      isActive
                        ? 'bg-gradient-to-r from-neon-pink to-neon-amber bg-clip-text text-transparent'
                        : ''
                    }`}
                  >
                    {t.icon}
                  </span>
                  <span className="text-xs font-medium">{t.label}</span>
                  <span
                    className={`h-0.5 w-8 rounded-full transition-all duration-300 ${
                      isActive ? 'bg-gradient-to-r from-neon-pink to-neon-amber' : 'bg-transparent'
                    }`}
                  />
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
