/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ['class'],
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#005B96',
          foreground: '#FFFFFF',
          hover: '#004B7C'
        },
        secondary: {
          DEFAULT: '#D4AF37',
          foreground: '#FFFFFF',
          hover: '#B3922E'
        },
        background: {
          DEFAULT: '#F0F4F8'
        },
        success: '#10B981',
        warning: '#F59E0B',
        danger: '#EF4444',
        info: '#3B82F6'
      },
      fontFamily: {
        heading: ["'Tajawal'", 'sans-serif'],
        body: ["'Cairo'", 'sans-serif']
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)'
      },
      backdropBlur: {
        xs: '2px',
        sm: '4px',
        DEFAULT: '8px',
        md: '12px',
        lg: '16px',
        xl: '24px',
        '2xl': '40px',
        '3xl': '64px'
      }
    }
  },
  plugins: [require('tailwindcss-animate')]
};
