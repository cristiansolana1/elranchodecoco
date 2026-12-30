# El Rancho de Coco

Aplicación web para consultar disponibilidad, calcular presupuestos, solicitar reservas y administrar las fechas del salón de eventos El Rancho de Coco en Libertador General San Martín (Ledesma), Jujuy.

## Funcionalidades

- Consulta pública de disponibilidad y calendario interactivo.
- Reservas diurnas en bloques de seis horas.
- Cálculo de precios según fechas, cantidad de personas y configuración del predio.
- Inicio de sesión y registro mediante Google.
- Perfil de usuario y solicitud de reservas.
- Administración de reservas, fechas bloqueadas y configuración.
- Integración opcional con eventos de Google Calendar.
- Modo demo local con almacenamiento en `localStorage` cuando Firebase no está configurado.

## Tecnologías

- React 18
- Vite 5
- React Router
- Tailwind CSS
- Firebase Authentication
- Cloud Firestore
- Firebase Hosting
- Vitest
- ESLint

## Requisitos

- Node.js 18 o superior.
- npm.
- Proyecto de Firebase para utilizar autenticación, Firestore y hosting.
- Firebase CLI para publicar reglas y la aplicación.

## Instalación

Desde la raíz del proyecto:

```powershell
npm run install:web
```

También puedes instalar las dependencias del paquete web directamente:

```powershell
cd web-app
npm install
cd ..
```

## Configuración

### Variables de Firebase

Copia el archivo de ejemplo:

```powershell
Copy-Item web-app/.env.example web-app/.env
```

El archivo debe contener los valores Web de Firebase:

```dotenv
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

Estos valores se obtienen en Firebase Console:

**Configuración del proyecto > Tus aplicaciones > Configuración de la app web**.

Los archivos `.env` y `.env.local` están excluidos de Git. Si falta alguna variable, Vite muestra una configuración incompleta al iniciar la aplicación.

### Firebase Authentication

1. Crea o selecciona un proyecto de Firebase.
2. Habilita el proveedor de Google en **Authentication > Sign-in method**.
3. Agrega los dominios locales y de hosting en **Authentication > Settings > Authorized domains**.

### Firestore

1. Crea una base de datos de Firestore.
2. Publica las reglas incluidas en `firestore.rules`.
3. Mantén las operaciones administrativas protegidas por el campo `role == "admin"` del documento `users/{uid}`.

### Registrar el primer administrador

1. Inicia sesión en la aplicación con la cuenta de Google que será administradora.
2. Copia el UID del usuario desde Firebase Console.
3. Crea o edita `users/{UID}` en Firestore.
4. Establece el campo `role` en `admin`.
5. Cierra y vuelve a iniciar sesión.

Los usuarios nuevos reciben el rol `client` al completar su perfil. No expongas ninguna opción pública para crear o modificar roles de administrador. Para entornos más exigentes se recomienda migrar después a Firebase Admin custom claims.

## Ejecución local

Desde la raíz:

```powershell
npm run dev
```

El servidor de Vite suele estar disponible en `http://localhost:5173`.

Si no se configura Firebase, la aplicación inicia en modo demo y conserva datos de prueba en `localStorage`. Este modo no reemplaza Firebase y no debe utilizarse para datos reales de producción.

## Comandos

Desde la raíz del proyecto:

| Comando | Descripción |
| --- | --- |
| `npm run install:web` | Instala las dependencias de `web-app`. |
| `npm run dev` | Inicia el servidor de desarrollo de Vite. |
| `npm test` | Ejecuta las pruebas con Vitest. |
| `npm run lint` | Ejecuta ESLint y falla ante warnings. |
| `npm run build` | Genera el sitio de producción en `web-app/dist`. |
| `npm run preview` | Sirve localmente la compilación de producción. |

También puedes ejecutar los comandos dentro de `web-app` con `npm run <comando>`.

## Arquitectura

```text
.
├── README.md
├── package.json
├── firebase.json
├── firestore.rules
├── .firebaserc
└── web-app/
    ├── src/
    │   ├── components/       # Layout y límites de errores
    │   ├── hooks/            # Hooks de autenticación
    │   ├── pages/            # Inicio, calendario y administración
    │   └── services/
    │       ├── firebase.js   # Firebase y almacenamiento demo
    │       ├── authContext.jsx
    │       ├── googleCalendar.js
    │       └── pricingEngine.js
    ├── public/
    ├── .env.example
    └── package.json
```

### Rutas principales

- `/`: página pública y disponibilidad.
- `/login`: inicio de sesión con Google.
- `/register`: registro y perfil del usuario.
- `/calendar`: calendario de reservas.
- `/admin`: administración de reservas y fechas.
- `/admin/ajustes`: configuración del predio.

### Colecciones de Firestore

- `users`: perfiles y roles.
- `bookings`: reservas solicitadas y su estado.
- `blockedDates`: fechas no disponibles.
- `propertyConfig`: configuración pública y administrativa del predio.

Las reglas de `firestore.rules` permiten lecturas públicas de configuración y fechas bloqueadas, pero restringen las modificaciones a administradores y las reservas a usuarios autenticados.

En administración, los clientes se buscan por prefijo de nombre o teléfono; no se descargan todos los perfiles al abrir el panel. La primera búsqueda crea los campos normalizados de búsqueda de perfiles existentes una sola vez. Las consultas posteriores están limitadas y usan los índices de `firestore.indexes.json`.

## Google Calendar

Desde Ajustes de administración se puede configurar la URL del calendario destino. El panel administrativo permite añadir manualmente reservas confirmadas a ese Google Calendar mediante un enlace generado por `web-app/src/services/googleCalendar.js`.

La aplicación no consulta ni sincroniza eventos existentes de Google Calendar. La disponibilidad se determina mediante las reservas y fechas bloqueadas almacenadas en Firestore o en el modo demo local.

## Compilación

Genera el sitio estático:

```powershell
npm run build
```

El resultado se crea en `web-app/dist`.

## Despliegue en Firebase

Instala e inicia sesión en Firebase CLI si todavía no lo has hecho:

```powershell
npm install -g firebase-tools
firebase login
```

Configura el proyecto activo:

```powershell
firebase use elranchodecoco
```

Luego compila y publica las reglas, los índices de Firestore y el hosting:

```powershell
npm run build
firebase deploy --only firestore:rules,firestore:indexes,hosting
```

La configuración de `firebase.json` publica `web-app/dist` y redirige todas las rutas al `index.html` para admitir React Router.
