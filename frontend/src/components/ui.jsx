export function SleekSpinner() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-void">
      <div className="w-10 h-10 rounded-full border-2 border-white/10 border-t-neon-pink animate-spin" />
    </div>
  );
}

export function Chip({ active, children, onClick }) {
  return (
    <button type="button" onClick={onClick} className={`chip ${active ? 'chip-active' : 'text-silver'}`}>
      {children}
    </button>
  );
}

export function SelectCard({ active, title, subtitle, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`card w-full text-left p-5 ${
        active ? 'border-neon-pink/60 shadow-glow' : 'hover:border-white/20'
      }`}
    >
      <div className="text-white font-semibold">{title}</div>
      {subtitle && <div className="text-sm text-white/40 mt-1">{subtitle}</div>}
    </button>
  );
}

export function Field({ label, children }) {
  return (
    <label className="block">
      <span className="block text-sm text-white/50 mb-2">{label}</span>
      {children}
    </label>
  );
}
