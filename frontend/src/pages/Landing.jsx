import { Link } from 'react-router-dom';
import Logo, { Emblem } from '../components/Logo';

export default function Landing() {
  return (
    <div className="min-h-screen bg-void relative overflow-hidden">
      {/* ambient neon glow */}
      <div className="absolute -top-40 -right-40 w-[32rem] h-[32rem] rounded-full bg-neon-pink/10 blur-[120px]" />
      <div className="absolute -bottom-40 -left-40 w-[32rem] h-[32rem] rounded-full bg-neon-amber/10 blur-[120px]" />

      <header className="relative flex items-center justify-between px-8 py-6 max-w-6xl mx-auto">
        <Logo size={36} />
        <nav className="flex items-center gap-3">
          <Link to="/login" className="btn-ghost">Sign in</Link>
          <Link to="/signup" className="btn-primary">Get started</Link>
        </nav>
      </header>

      <main className="relative max-w-6xl mx-auto px-8 pt-24 pb-32 text-center">
        <div className="flex justify-center mb-10"><Emblem size={110} /></div>
        <h1 className="font-display italic font-black text-5xl md:text-7xl text-white leading-tight">
          Train like it's a
          <span className="block bg-gradient-to-r from-neon-pink to-neon-amber bg-clip-text text-transparent">
            getaway.
          </span>
        </h1>
        <p className="mt-8 text-lg text-white/40 max-w-xl mx-auto">
          AI-built programs, trainer-grade coaching, and a live map of your crew.
          The premium fitness platform for trainers and clients.
        </p>
        <div className="mt-12 flex justify-center gap-4">
          <Link to="/signup" className="btn-primary text-lg px-10 py-4">Start training</Link>
          <Link to="/login" className="btn-ghost text-lg px-10 py-4">I have an account</Link>
        </div>

        <div className="mt-32 grid md:grid-cols-3 gap-6 text-left">
          {[
            ['AI Workout Engine', 'Trainers describe the session. Claude builds the structured program instantly.'],
            ['Machine Scanner', 'Snap a photo of any machine. We identify it and add it to your equipment profile.'],
            ['Go Live', 'Flip out of Ghost Mode and see which friends are training within 500 meters.'],
          ].map(([title, body]) => (
            <div key={title} className="card p-8 hover:border-white/15">
              <h3 className="text-white font-semibold text-lg">{title}</h3>
              <p className="mt-3 text-white/40 text-sm leading-relaxed">{body}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
