/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{html,ts}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#003876', // Azul Institucional
          dark: '#00254e'
        },
        secondary: {
          DEFAULT: '#005E70', // Azul Petróleo
          light: '#007b92'
        },
        accent: {
          DEFAULT: '#F2A900', // Dorado
          hover: '#d49400'
        },
        background: '#F3F4F6', // Gris claro
        surface: '#FFFFFF', // Blanco
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
