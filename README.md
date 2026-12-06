# Crónicas del Ingenio

Blog interactivo de divulgación científica y tecnológica con 7 historias reales de ingeniería que cambiaron el mundo, micro-laboratorios, simulaciones rápidas y una mini base de datos SQLite integrada dentro del proyecto para guardar **correos**, **comentarios** y **reacciones**.

## Estructura del proyecto

```text
cronicas-del-ingenio/
├── index.html                  # Estructura editorial, vistas de los 7 artículos y comentarios
├── server.js                   # Servidor HTTP nativo (sin dependencias) + API REST
├── package.json                # Comandos npm start y npm run inspect-db
├── backend/
│   ├── db.js                   # Mini base de datos SQLite (node:sqlite)
│   ├── env.js                  # Cargador liviano de .env (sin dependencias)
│   ├── mailer.js               # Envío gratuito de códigos OTP (Brevo / Resend / consola)
│   └── inspect-db.js           # Utilidad de terminal para ver usuarios, correos y comentarios
├── data/
│   └── blog.db                 # Archivo SQLite generado automáticamente al iniciar el servidor
├── css/
│   └── styles.css              # Estilos globales, glassmorphism, cuadrícula técnica y animaciones
└── js/
    ├── config/
    │   └── tailwind-config.js  # Configuración de paleta y tipografías para Tailwind CDN
    ├── data/
    │   └── articles.js         # Metadatos editoriales, categorías y fuentes históricas
    ├── core/
    │   ├── api.js              # Cliente HTTP para /api/* con respaldo automático en localStorage
    │   ├── audio.js            # Efectos Web Audio API y música ambiental generativa
    │   ├── auth.js             # Registro, inicio de sesión, modal y estado de usuario
    │   ├── background.js       # Canvas de fondo con ondas y red de nodos
    │   ├── blog.js             # Enrutamiento, catálogo, filtros, progreso y newsletter
    │   └── comments.js         # Comentarios en hilo (con sesión), votos útiles y moderación
    ├── labs/
    │   ├── day1-enigma.js      # Día 01: Rotores, crib y simulador rápido de Enigma
    │   ├── day2-radar.js       # Día 02: Eco de radio y radar PPI 360°
    │   ├── day3-reactor.js     # Día 03: Reacción en cadena y consola Chicago Pile-1
    │   ├── day4-blackbox.js    # Día 04: Cinta metálica y laboratorio forense Vuelo 1954
    │   ├── day5-apollo.js      # Día 05: Teclado DSKY y alunizaje del Módulo Águila
    │   ├── day6-internet.js    # Día 06: Conmutación de paquetes y enrutamiento ARPANET
    │   └── day7-quantum.js     # Día 07: Superposición de qubit y búsqueda cuántica Q-LAB
    └── main.js                 # Punto de entrada, eventos globales y bucle único de animación
```

## Cómo ejecutarlo con la base de datos SQLite

Requiere **Node.js 22.5+** (no necesita `npm install`):

```bash
npm start
```

Luego abre `http://localhost:3000`. Al arrancar se crea automáticamente `data/blog.db` con las tablas:
- `users` y `sessions` — cuentas de lectores (contraseñas cifradas con `scrypt`) y sesiones por cookie `HttpOnly`.
- `subscribers` — correos del formulario de newsletter (sin duplicados).
- `comments` — comentarios y respuestas por artículo (`article_day` 1 a 7, vinculados a `user_id`).
- `reactions` — contadores de reacciones por artículo.

Para inspeccionar los correos y comentarios guardados desde la terminal:

```bash
npm run inspect-db
```

## Endpoints de la API

- `GET /api/health` — estado de la base de datos, modo de correo y totales.
- `POST /api/auth/register` — crea cuenta pendiente y envía un código OTP de 6 dígitos al correo.
- `POST /api/auth/verify-email` — valida `{ "email", "code" }`, activa la cuenta e inicia sesión.
- `POST /api/auth/resend-code` — reenvía un nuevo código de 6 dígitos (con espera anti-spam de 30s).
- `POST /api/auth/login` — valida `{ "email", "password" }` (exige correo verificado) e inicia sesión por cookie `HttpOnly`.
- `POST /api/auth/logout` — cierra la sesión activa.
- `GET /api/auth/me` — devuelve el usuario autenticado actual.
- `POST /api/subscribers` — guarda `{ "email": "correo@ejemplo.com" }`.
- `GET /api/comments/counts` — devuelve el total de comentarios por día para la portada.
- `GET /api/comments?day=1` — lista comentarios y respuestas del artículo indicado.
- `POST /api/comments` — requiere sesión activa; guarda `{ "day": 1, "content": "Comentario", "parentId": null }`.
- `POST /api/comments/:id/like` — suma un voto útil (`👍`) al comentario.
- `DELETE /api/comments/:id` — elimina un comentario si eres su autor o usando el encabezado `x-admin-key`.
- `GET /api/reactions?day=1` y `POST /api/reactions` — lee o alterna la reacción del usuario (1 por persona).

### Activar correos reales de verificación gratis (Brevo)

Por defecto, sin configurar nada, el servidor imprime el código de 6 dígitos en la terminal (`MODO CONSOLA`) para que puedas probar al instante.

Para enviar correos reales gratis (300/día, sin comprar dominio propio):
1. Crea una cuenta gratuita en **Brevo** y verifica tu correo como remitente (*Senders*).
2. Copia `.env.example` como `.env` en la raíz del proyecto.
3. Descomenta y completa `BREVO_API_KEY` y `MAIL_FROM`, y reinicia `npm start`.

### Moderación de comentarios

Desde cualquier artículo puedes pulsar **🛡 Moderar** e ingresar tu clave para habilitar el botón de borrado:
- Clave por defecto: `ingenio-admin`
- Para usar tu propia clave al iniciar el servidor:
  ```powershell
  $env:ADMIN_KEY="mi-clave-secreta"; npm start
  ```

> **Nota:** si abres `index.html` directamente sin servidor (o en GitHub Pages), el blog sigue funcionando usando `localStorage` como respaldo automático.
