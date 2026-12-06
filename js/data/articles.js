/* =========================================================================
   CATÁLOGO EDITORIAL Y METADATOS — CRÓNICAS DEL INGENIO
   ========================================================================= */

window.Cronicas = window.Cronicas || {};

window.Cronicas.TOTAL_DAYS = 7;

window.Cronicas.CATEGORIES = [
  'Todas',
  'Guerra y Criptografía',
  'Energía y Aviación',
  'Espacio',
  'Redes y Computación'
];

window.Cronicas.DAY_META = {
  0: {
    slug: 'inicio',
    label: 'Portada',
    title: 'Crónicas del Ingenio — Blog Interactivo',
    footer: 'Portada · Temporada 01'
  },
  1: {
    slug: 'dia-01-enigma',
    label: '01 · Enigma',
    decade: '1940s',
    category: 'Guerra y Criptografía',
    date: '01 Dic 2026',
    readTime: '4 min lectura · ⚡ 10s sim',
    headline: 'Cómo una sola mente rompió el código secreto de la Alemania nazi',
    summary: 'La historia de Alan Turing en el Barracón 8, la falla del reflector y cómo descifrar una señal interceptada.',
    title: 'Crónicas del Ingenio — Día 01: La máquina Enigma',
    footer: 'Día 01: La máquina Enigma',
    sources: [
      'Bletchley Park Trust — Archivos oficiales del Barracón 8 y la máquina Bombe.',
      'Andrew Hodges — "Alan Turing: The Enigma".'
    ]
  },
  2: {
    slug: 'dia-02-radar',
    label: '02 · Radar',
    decade: '1930s',
    category: 'Guerra y Criptografía',
    date: '02 Dic 2026',
    readTime: '3 min lectura · ⚡ 10s sim',
    headline: 'El radar: cómo aprendimos a ver en la oscuridad',
    summary: 'Del fallido "rayo de la muerte" a la camioneta de Daventry que salvó los cielos de Londres en 1940.',
    title: 'Crónicas del Ingenio — Día 02: El Radar',
    footer: 'Día 02: El Radar',
    sources: [
      'Imperial War Museums — Experimento de Daventry (1935) y red Chain Home.',
      'Robert Watson-Watt — "Three Steps to Victory".'
    ]
  },
  3: {
    slug: 'dia-03-reactor',
    label: '03 · Reactor',
    decade: '1942',
    category: 'Energía y Aviación',
    date: '03 Dic 2026',
    readTime: '3 min lectura · ⚡ 7s sim',
    headline: 'Chicago Pile-1: el fuego atómico bajo un estadio',
    summary: 'Enrico Fermi, 40.000 bloques de grafito bajo las gradas de Chicago y un hacha como último freno de emergencia.',
    title: 'Crónicas del Ingenio — Día 03: Chicago Pile-1',
    footer: 'Día 03: El Primer Reactor Nuclear',
    sources: [
      'University of Chicago Library — Archivos de Chicago Pile-1 (2 dic 1942).',
      'Richard Rhodes — "The Making of the Atomic Bomb".'
    ]
  },
  4: {
    slug: 'dia-04-caja-negra',
    label: '04 · Caja Negra',
    decade: '1950s',
    category: 'Energía y Aviación',
    date: '04 Dic 2026',
    readTime: '3 min lectura · ⚡ 10s sim',
    headline: 'La Caja Negra: el testigo que nunca muere',
    summary: 'Cómo las tragedias del jet Comet impulsaron a David Warren a crear la memoria indestructible de la aviación.',
    title: 'Crónicas del Ingenio — Día 04: La Caja Negra',
    footer: 'Día 04: La Caja Negra',
    sources: [
      'DSTG Australia — Prototipo ARL Flight Memory Unit de David Warren (1956).',
      'RAE Farnborough — Informe forense sobre la fatiga del De Havilland Comet.'
    ]
  },
  5: {
    slug: 'dia-05-apolo',
    label: '05 · Apolo 11',
    decade: '1969',
    category: 'Espacio',
    date: '05 Dic 2026',
    readTime: '4 min lectura · ⚡ 10s sim',
    headline: 'Apolo 11: del Saturno V al Mar de la Tranquilidad',
    summary: 'El coloso de tres etapas, el teclado DSKY y el software de prioridades de Margaret Hamilton ante la Alarma 1202.',
    title: 'Crónicas del Ingenio — Día 05: Misión Apolo 11',
    footer: 'Día 05: Misión Apolo 11',
    sources: [
      'NASA History — "Apollo 11 Lunar Surface Journal" y Alarma 1202.',
      'MIT Instrumentation Laboratory — Código del Apollo Guidance Computer.'
    ]
  },
  6: {
    slug: 'dia-06-internet',
    label: '06 · Internet',
    decade: '1969–1989',
    category: 'Redes y Computación',
    date: '06 Dic 2026',
    readTime: '3 min lectura · ⚡ 10s sim',
    headline: 'El Nacimiento de Internet: la red indestructible',
    summary: 'El primer mensaje que colapsó en "LO" y la conmutación de paquetes diseñada para sobrevivir a cualquier corte.',
    title: 'Crónicas del Ingenio — Día 06: El Nacimiento de Internet',
    footer: 'Día 06: El Nacimiento de Internet',
    sources: [
      'UCLA Kleinrock Center — Bitácora de la primera transmisión ARPANET (1969).',
      'Paul Baran (RAND) — "On Distributed Communications" (1964).'
    ]
  },
  7: {
    slug: 'dia-07-cuantica',
    label: '07 · Cuántica',
    decade: 'Hoy',
    category: 'Redes y Computación',
    date: '07 Dic 2026',
    readTime: '4 min lectura · ⚡ 10s sim',
    headline: 'Las Computadoras Cuánticas',
    summary: 'Superposición, interferencia de ondas y frío extremo a 15 milikelvin para calcular problemas imposibles para el silicio.',
    title: 'Crónicas del Ingenio — Día 07: Las Computadoras Cuánticas',
    footer: 'Día 07: Las Computadoras Cuánticas',
    sources: [
      'Lov Grover (Bell Labs, 1996) — Algoritmo de búsqueda cuántica.',
      'NIST — Estándares de Criptografía Poscuántica (PQC).'
    ]
  }
};
