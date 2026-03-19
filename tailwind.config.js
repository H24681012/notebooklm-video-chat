/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        nlm: {
          bg: '#0c0e12',
          panel: '#1e1f24',
          surface: '#25262b',
          'surface-dim': '#161a21',
          border: '#3e3f44',
          blue: '#97b8ff',
          'blue-bright': '#adc6ff',
          text: '#e0e5f5',
          'text-secondary': '#a5abba',
          muted: '#5b5b61',
          hover: '#2a2b30',
          'hover-light': '#2f3036',
        },
      },
      fontFamily: {
        headline: ['Manrope', 'sans-serif'],
        body: ['Inter', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
