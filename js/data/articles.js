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
    ],
    todayIntro: 'Romper Enigma no solo acortó la guerra: dio origen a la computación moderna y a la seguridad digital que usas cada vez que abres el teléfono.',
    todayImpact: [
      { icon: '🔒', title: 'WhatsApp y pagos seguros', desc: 'El cifrado de extremo a extremo y el candado HTTPS de tu navegador heredan las matemáticas nacidas en Bletchley Park.' },
      { icon: '💻', title: 'Computadoras programables', desc: 'Las ideas de Alan Turing sentaron la base teórica de toda laptop, consola y teléfono inteligente moderno.' },
      { icon: '🛡️', title: 'Ciberseguridad diaria', desc: 'Cada contraseña protegida y cada sesión bancaria actual sigue la misma carrera entre cifrado y descifrado.' }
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
    ],
    todayIntro: 'Aquellas ondas de radio que detectaron aviones sobre Inglaterra hoy trabajan en silencio en tu cocina, en tu auto y en el pronóstico del clima.',
    todayImpact: [
      { icon: '🌧️', title: 'Clima en tu teléfono', desc: 'Los radares meteorológicos Doppler rastrean lluvias, tormentas y granizo en tiempo real antes de que salgas de casa.' },
      { icon: '🚗', title: 'Frenado automático', desc: 'Pequeños radares en el parachoques de los autos miden la distancia al vehículo delantero incluso entre niebla densa.' },
      { icon: '🍲', title: 'Aviación y microondas', desc: 'Guía cada vuelo comercial del mundo y su pieza clave (el magnetrón) dio origen por accidente al horno microondas.' }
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
    ],
    todayIntro: 'Controlar una reacción en cadena bajo un estadio abrió puertas que van mucho más allá de las centrales eléctricas: hoy salva vidas en hospitales y explora Marte.',
    todayImpact: [
      { icon: '⚡', title: 'Energía sin emisiones directas', desc: 'Centrales derivadas de ese principio generan electricidad continua sin emitir CO₂ durante su operación.' },
      { icon: '🏥', title: 'Medicina nuclear y diagnósticos', desc: 'Isótopos producidos en reactores permiten tomografías PET y tratamientos contra el cáncer en hospitales de todo el mundo.' },
      { icon: '🚀', title: 'Exploración del espacio profundo', desc: 'Baterías nucleares mantienen activos al rover Perseverance en Marte y a las sondas Voyager fuera del sistema solar.' }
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
    ],
    todayIntro: 'El invento de David Warren transformó la forma en que la ingeniería aprende de cada error, haciendo mucho más seguros los viajes y la tecnología diaria.',
    todayImpact: [
      { icon: '✈️', title: 'Vuelos y ventanas redondas', desc: 'La investigación forense redujo drásticamente los accidentes aéreos y dio origen a las ventanas ovaladas que evitan fracturas.' },
      { icon: '🚘', title: 'Mini cajas negras en autos', desc: 'Los vehículos modernos incluyen registradores EDR que graban frenado, velocidad y airbags en los segundos previos a un impacto.' },
      { icon: '📊', title: 'Registros (logs) de software', desc: 'La idea de grabar eventos críticos en bucle continuo hoy sostiene la detección de fallos en bancos, trenes y servidores.' }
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
    ],
    todayIntro: 'La carrera a la Luna fue el mayor acelerador de microelectrónica y software confiable del siglo XX; llevas su herencia directamente en el bolsillo.',
    todayImpact: [
      { icon: '📱', title: 'Microchips cotidianos', desc: 'El programa Apolo financió la producción masiva de los primeros circuitos integrados, abaratando el camino hacia los smartphones.' },
      { icon: '🧩', title: 'Software tolerante a fallos', desc: 'El sistema de prioridades de Margaret Hamilton inspiró la ingeniería de software moderna que evita bloqueos críticos.' },
      { icon: '📷', title: 'Cámaras y materiales diarios', desc: 'Impulsó tecnologías presentes en sensores de cámaras digitales, mantas térmicas, filtros de agua y espuma viscoelástica.' }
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
    ],
    todayIntro: 'Dividir un mensaje en paquetes independientes que esquivan rutas caídas es el motor invisible detrás de casi todo lo que haces hoy frente a una pantalla.',
    todayImpact: [
      { icon: '🎬', title: 'Streaming y videollamadas', desc: 'Cada película en 4K y cada llamada internacional viaja troceada en millones de paquetes que se reensamblan en milisegundos.' },
      { icon: '☁️', title: 'Nube, trabajo y estudio online', desc: 'La arquitectura descentralizada de ARPANET permite desde clases virtuales y mapas GPS hasta el servidor donde corre este blog.' },
      { icon: '🌍', title: 'Un planeta conectado', desc: 'Los protocolos TCP/IP nacidos en esa época enlazan hoy miles de millones de teléfonos, bancos, hospitales y sensores.' }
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
    ],
    todayIntro: 'Aunque todavía está en desarrollo, la computación cuántica ya está moldeando la próxima década de la ciencia, la energía y la seguridad en internet.',
    todayImpact: [
      { icon: '🧬', title: 'Nuevos fármacos y materiales', desc: 'Simular moléculas reales permitirá diseñar medicamentos más efectivos, fertilizantes limpios y baterías de mayor duración.' },
      { icon: '🧭', title: 'Optimización a gran escala', desc: 'Resolver problemas con millones de variables simultáneas mejorará rutas logísticas, tráfico urbano y redes eléctricas.' },
      { icon: '🔐', title: 'Criptografía poscuántica', desc: 'Navegadores y bancos ya están adoptando nuevos códigos seguros frente a computadoras cuánticas, cerrando el círculo con el Día 01.' }
    ]
  }
};
