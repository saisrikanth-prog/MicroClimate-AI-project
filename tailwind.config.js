/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        canvas: {
          DEFAULT: '#090E1A',
          elevated: '#0C1324',
        },
        sidebar: '#060A13',
        surface: {
          DEFAULT: '#0F1729',
          hover: '#141F36',
          inset: '#0B1120',
        },
        accent: {
          teal: '#14B8A6',
          tealBright: '#2DD4BF',
          sky: '#38BDF8',
        },
        status: {
          warning: '#F59E0B',
          critical: '#E05252',
        },
      },
      borderColor: {
        subtle: 'rgba(148, 163, 184, 0.12)',
        default: 'rgba(148, 163, 184, 0.18)',
      },
    },
  },
  plugins: [],
};
