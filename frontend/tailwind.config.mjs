/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{astro,html,js,jsx,ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Manrope', 'Roboto', 'system-ui', 'sans-serif'],
      },
      colors: {
        primary: {
          DEFAULT: '#5048e5',
          50: '#eef2ff',
          100: '#e0e7ff',
          200: '#c7d2fe',
          300: '#a5b4fc',
          400: '#818cf8',
          500: '#5048e5',
          600: '#4338ca',
          700: '#3730a3',
          800: '#312e81',
          900: '#1e1b4e',
        },
        surface: {
          DEFAULT: '#ffffff',
          dim: '#f6f6f8',
          container: '#f3f4f6',
          'container-high': '#e5e7eb',
        },
        'on-surface': {
          DEFAULT: '#111827',
          variant: '#6b7280',
        },
        outline: {
          DEFAULT: '#dcdce5',
        },
        error: {
          DEFAULT: '#dc2626',
        },
        warning: {
          DEFAULT: '#f59e0b',
        },
      },
      borderRadius: {
        '3xl': '1.5rem',
        '4xl': '2rem',
      },
    },
  },
  plugins: [],
};
