/* Configuración de tema para Tailwind CSS CDN */
tailwind.config = {
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        display: ['"Space Grotesk"', 'sans-serif'],
        sans: ['Inter', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        lab: {
          bg: '#080B10',
          panel: '#0F1520',
          cyan: '#00F0B5',
          emerald: '#10B981',
          amber: '#FF9F1C',
          danger: '#FF4D6D',
        }
      }
    }
  }
};
