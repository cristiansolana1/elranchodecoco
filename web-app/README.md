# El Rancho de Coco - Versión Web

Aplicación web responsive para gestionar el alquiler de "El Rancho de Coco".

## Tecnologías Utilizadas

- **React 18** con React Router para navegación
- **Firebase** (Authentication + Firestore) como backend
- **Vite** como bundler de desarrollo
- **Material Design** concepts con clases Tailwind-like

## Estructura del Proyecto

```
web-app/
├── package.json          # Dependencias y scripts
├── index.html           # Punto de entrada HTML
├── vite.config.js       # Configuración de Vite (se genera al instalar)
├── src/
│   ├── main.jsx         # Renderizado de React
│   ├── App.jsx          # Componente raíz con routing
│   ├── index.css        # Estilos personalizados
│   ├── services/
│   │   └── firebase.js  # Configuración e integración Firebase
│   ├── components/
│   │   └── Layout.jsx   # Navbar + sidebar + outlet
│   └── pages/
│       ├── login.jsx    # Pantalla de login/registro
│       ├── register.jsx # Registro de nuevos usuarios
│       ├── calendar.jsx # Calendario principal (cliente)
│       └── admin.jsx    # Panel de administración
└── README.md            # Esta documentación
```

## Flujo de Usuarios

### 1. Auth (Autenticación)
- Acceso en `/login` y `/register`
- Role detection: `admin@elranchodecoco.com` → Admin, demás → Cliente
- Persistencia de sesión con Firebase Auth

### 2. Calendar (Calendario - Cliente)
- Visita `/calendar` después de login
- Calendario mensual interactivo con marcadores:
  - 🟢 **Disponible**: Puedo reservar
  - 🟡 **Pendiente**: Reserva esperando admin
  - 🔴 **Reservado/Bloqueado**: No disponible
- Al hacer clic en fecha disponible → formulario de reserva
- Estado "PENDIENTE" hasta que admin apruebe

### 3. Admin (Panel Administración)
- Acceso en `/admin` solo para admin@elranchodecoco.com
- Ver todas las reservas (todas las fechas)
- Bloquear/liberar fechas manualmente
- Ver detalles de reservas individuales

## Configuración Firebase

1. Crear proyecto en [console.firebase.google.com](https://console.firebase.google.com) y registrar una app Web.
2. Habilitar Authentication > Sign-in method > Google y agregar el dominio de la app en Authorized domains.
3. Crear una base de Firestore y publicar las reglas de `../firestore.rules`.
4. Copiar `web-app/.env.example` a `web-app/.env` y completar las seis variables con los valores individuales de la configuración de la app Web. Usa `VARIABLE=valor`, sin comillas, comas ni el objeto `firebaseConfig` completo. No pegues estos valores en el código fuente.
5. Reiniciar Vite después de cambiar `.env`. Sin configuración, la app usa el modo demo local; con configuración, los errores de Firebase se muestran y no se sustituyen por datos locales.
6. Las reglas Firestore están optimizadas para:
   - Clientes: solo pueden crear/leer sus propias reservas
   - Admin: puede aprobar, bloquear, editar configuración

## Scripts Disponibles

```bash
# Instalar dependencias
npm install

# Iniciar servidor de desarrollo
npm run dev

# Construir para producción
npm run build

# Previsualizar build
npm run preview
```

## Despliegue

### Vercel (recomendado)
```bash
npm install -g vercel
vercel
vercel --prod
```

### Netlify
1. Conectar repositorio GitHub
2. Configurar: Build command: `npm run build`, Publish directory: `dist`
3. Desplegar

### Firebase Hosting
```bash
npm install -g firebase-tools
firebase init
firebase deploy
```

## Personalización

- **Colores**: Modificar variables CSS en `src/index.css`
- **Fechas**: Formatos en `new Date()` y `toLocaleDateString()`
- **Propiedades**: Agregar campos en `PropertyConfig` y `PropertyConfig`
- **Reservas**: Extender `createReserva` con más campos (fecha fin, observaciones, etc.)

## Modo Desarrollo vs Produccíon

- **Dev**: `npm run dev` - Hot Module Replacement, localhost:5173
- **Build**: `npm run build` - Genera `dist/` optimizado
- **Analyze**: `npm run build ----mode=analyze` para ver tamaño de bundles