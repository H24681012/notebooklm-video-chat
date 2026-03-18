/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        nlm: {
          bg: '#020617',           // slate-950 — deepest background
          panel: '#0f172a',        // slate-900 — side panels, top bar
          surface: '#1e293b',      // slate-800 — cards, buttons, inputs
          border: '#1e293b',       // slate-800 — borders
          blue: '#4285f4',         // Google blue accent
          text: '#ffffff',         // white — primary text
          'text-secondary': '#94a3b8', // slate-400 — secondary text
          hover: '#334155',        // slate-700 — hover states
          muted: '#64748b',        // slate-500 — placeholder/muted
        },
      },
    },
  },
  plugins: [],
};
