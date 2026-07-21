/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        void: '#000000',
        obsidian: '#0B0B0F',
        graphite: '#15151C',
        silver: '#C7C9D1',
        neon: { pink: '#FF2E9A', amber: '#FFB454' },
      },
      fontFamily: {
        display: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 24px rgba(255, 46, 154, 0.25)',
        'glow-amber': '0 0 24px rgba(255, 180, 84, 0.2)',
      },
    },
  },
  plugins: [],
};
