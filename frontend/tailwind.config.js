/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        exam: {
          primary: '#D80621', // Canadian Red
          secondary: '#D80621', // Canadian Red
          accent: '#10b981', // Green for Save & Next
          danger: '#ef4444', // Red for Clear
          review: '#FBBF24', // Amber/Yellow for Mark for Review (complements red)
          surface: '#f8fafc', // Light slate background
        }
      },
      boxShadow: {
        'premium': '0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.05)',
        'inner-soft': 'inset 0 2px 4px 0 rgba(0, 0, 0, 0.05)',
      }
    },
  },
  plugins: [],
}
