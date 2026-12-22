/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      // Màu thương hiệu Stylezone (theme.js) cho trang quản trị: brand = xanh petrol, ink = chữ, ivory = nền
      colors: {
        brand: {
          50: '#EEF5F7',
          100: '#D9E8ED',
          200: '#B5D2DC',
          300: '#86B3C3',
          400: '#5592A7',
          500: '#3A7D94',
          600: '#2E6F86',
          700: '#255A6D',
          800: '#1E4757',
          900: '#163846',
        },
        ink: '#15242F',
        navy: '#0F2233',
        ivory: '#F1F5F6',
        line: '#D5DFE1',
      },
    },
  },
  plugins: [],
};