import { useState } from 'react';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

export const isoDate = (y, m, d) =>
  `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

export const todayIso = () => {
  const n = new Date();
  return isoDate(n.getFullYear(), n.getMonth(), n.getDate());
};

/* Month calendar where any number of days can be toggled on or off.
   `selected` is a Set of ISO date strings. */
export default function MultiDateCalendar({ selected, onToggle, startMonth }) {
  const first = startMonth ? new Date(`${startMonth}T00:00:00`) : new Date();
  const [view, setView] = useState({ y: first.getFullYear(), m: first.getMonth() });

  const current = todayIso();
  const daysInMonth = new Date(view.y, view.m + 1, 0).getDate();
  const firstWeekday = (new Date(view.y, view.m, 1).getDay() + 6) % 7; // Monday-first

  const shift = (delta) => {
    const d = new Date(view.y, view.m + delta, 1);
    setView({ y: d.getFullYear(), m: d.getMonth() });
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <button type="button" className="btn-ghost py-1.5 px-4 text-sm" onClick={() => shift(-1)}>←</button>
        <span className="text-white font-semibold">{MONTHS[view.m]} {view.y}</span>
        <button type="button" className="btn-ghost py-1.5 px-4 text-sm" onClick={() => shift(1)}>→</button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((d) => (
          <div key={d} className="text-white/30 text-xs font-semibold uppercase tracking-wider py-2">{d}</div>
        ))}
        {Array.from({ length: firstWeekday }).map((_, i) => <div key={`pad-${i}`} />)}
        {Array.from({ length: daysInMonth }).map((_, i) => {
          const day = i + 1;
          const dayIso = isoDate(view.y, view.m, day);
          const isSelected = selected.has(dayIso);
          const isToday = dayIso === current;
          return (
            <div key={day} className="flex items-center justify-center py-0.5">
              <button
                type="button"
                onClick={() => onToggle(dayIso)}
                className={`w-9 h-9 flex items-center justify-center rounded-full text-sm transition-all duration-200 ${
                  isSelected
                    ? 'bg-gradient-to-br from-neon-pink to-neon-amber text-black font-bold shadow-glow'
                    : isToday
                      ? 'border border-neon-pink/60 text-white hover:bg-white/10'
                      : 'text-white/50 hover:bg-white/10 hover:text-white'
                }`}
              >
                {day}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
