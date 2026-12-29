# El Rancho de Coco - Versión Web (Única)

## ⚠️ IMPORTANTE: Versión Web Solo

**Este proyecto SOLO contiene la versión Web.** Ha sido eliminado el código Android original (APK/AAB).

### ¿Por qué esta decisión?
- Menor complejidad de mantenimiento
- Accesible desde cualquier dispositivo (móvil, tablet, desktop)
- Despliegue más sencillo (Vercel, Netlify, Firebase Hosting)
- Sin necesidad de configurar tiendas (Google Play, App Store)
- Actualizaciones instantáneas sin aprobación de tienda

## 🌐 Acceso a la Aplicación

### Despliegue Recomendado (Vercel)
```bash
cd elranchodecoco
npm install
vercel --prod
```

### URL Accesible
Una vez desplegado, la aplicación estará disponible en:
- `https://elranchodecoco.vercel.app` (ejemplo)
- O la URL que te proporcione tu proveedor de hosting

### Desplegar en Firebase Hosting

Desde la raíz del proyecto (donde está `firebase.json`), configurar las variables `VITE_FIREBASE_*` en `web-app/.env`, luego:

```bash
npm run build
firebase login
firebase use --add
firebase deploy --only hosting,firestore:rules
```

La configuración publica `web-app/dist`, aplica las reglas de `firestore.rules` y redirige las rutas de React Router a `index.html`.

### Características Accesibles
- ✅ Calendario mensual interactivo
- ✅ Login/Registro con Firebase Authentication
- ✅ Reservas de fechas
- ✅ Panel de administración (usuarios con `role: "admin"` en Firestore)
- ✅ Diseño responsive (móvil/desktop)

## 📁 Estructura del Proyecto

```
elranchodecoco/
├── package.json              # Dependencias: React, Firebase, Vite
├── index.html                # Punto de entrada HTML
├── vite.config.js            # Configuración de Vite
├── src/
│   ├── main.jsx              # Renderizado React
│   ├── App.jsx               # Enrutamiento React Router
│   ├── index.css             # Estilos personalizados
│   ├── services/
│   │   └── firebase.js       # Configuración Firebase Auth + Firestore
│   ├── components/
│   │   └── Layout.jsx        # Navbar + Router Outlet
│   └── pages/
│       ├── login.jsx         # Login y Registro
│       ├── register.jsx      # Nueva cuenta de usuario
│       ├── calendar.jsx      # Calendario cliente
│       └── admin.jsx         # Panel administración
├── firestore.rules           # Reglas de seguridad Firebase
└── README.md                 # Esta documentación
```

## 🔐 Flujo Completo

1. **Acceso Inicial**: Usuario visita la URL desplegada
2. **Auth State**: Firebase verifica sesión existente o redirige a `/login`
3. **Role Detection**:
   - Perfil con `role: "admin"` → Accede a `/admin`
   - Los demás perfiles → Rol **CLIENTE** → Accede a `/calendar`
4. **Experiencia Personalizada**:
   - **Cliente**: Ve calendario, puede solicitar reservas (estado PENDIENTE)
   - **Admin**: Ve todas las reservas, puede bloquear/liberar fechas, aprobar/rechazar

## ⚙️ Configuración Obligatoria

### Paso 1: Firebase Console
1. Ir a [console.firebase.google.com](https://console.firebase.google.com)
2. Crear nuevo proyecto (ej: "el-rancho-de-coco-web")
3. Registrar aplicación Web:
   - Nombre: "el-rancho-de-coco-web"
   - Paquete: cualquier nombre (ej: `elranchodecoco-web`)
4. Habilitar Autenticación:
   - Authentication > Get started
   - Sign-in method > Google > Enable
   - Agregar el dominio de la aplicación en Authorized domains
5. Habilitar Firestore:
   - Database > Create database
   - Location: us-central o europe-west

### Paso 2: Copiar Configuración
Copiar `web-app/.env.example` como `web-app/.env` y completar las variables con los valores de la configuración de la aplicación web de Firebase:

```javascript
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

### Paso 3: Reglas de Seguridad (firestore.rules)
Las reglas vienen preconfiguradas en el proyecto. Aplicarlas en Firebase Console:
- Database > Rules > pegar contenido de `firestore.rules`
- Desplazar y hacer clic en "Publish"
- Reiniciar el servidor Vite después de editar `.env`. Con Firebase configurado, los errores de conexión no activan el modo demo local.

**Reglas incluidas** (resumen):
- Clientes: solo pueden CREATE/READ sus propias reservas
- Admin (`users/{uid}.role == "admin"`): puede CREATE/UPDATE/DELETE operaciones administrativas
- Fechas bloqueadas: solo admin puede crear/borrar

## 🚀 Despliegue en Vercel (Paso a Paso)

```bash
# 1. Clonar o asegurar que archivos estén en tu computadora
git clone <tu-repo-o-descomprimir-zip>

# 2. Instalar dependencias
cd elranchodecoco
npm install

# 3. Desplegar en Vercel
vercel

# 4. Follow the prompts:
#    - Set up and deploy? Yes
#    - Which framework? Vite
#    - Where is your root directory? .
#    - Where do you want to build and output artifacts? dist
#    - Install framework presets? Yes

# 5. ¡Listo! Vercel dará una URL tipo: https://el-rancho-de-coco.vercel.app
```

## 🛠️ Desarrollo Local

```bash
# Instalar dependencias
npm install

# Iniciar servidor de desarrollo
npm run dev

# Abrir en navegador
#    http://localhost:5173

# Para build de producción
npm run build

# Para previsualizar build
npm run preview
```

## 📱 Flujo de Trabajo Recomendado

### Para Clientes (Usuarios Normales)
1. Visitar URL de la aplicación
2. Si no tienen cuenta: hacer clic en "Registrarse"
3. Ingresar correo/contraseña
4. Ser redirigido automáticamente al calendario
5. Ver fechas disponibles (verde) y reservarlas
6. Ver reservas pendientes en su historial

### Para Administradores
1. Iniciar sesión en la aplicación con la cuenta de Google que se promoverá a administrador.
2. En Firebase Console > Authentication, copiar su UID.
3. En Firestore, crear o editar `users/{UID}` y establecer `role` como `admin`.
4. En `/admin/ajustes`, indicar el número de WhatsApp de contacto con el código de país y guardar.
5. Cerrar y volver a iniciar sesión y acceder al panel `/admin`.
6. Ver calendario, bloquear fechas y gestionar solicitudes de reserva.

Los usuarios nuevos reciben `role: "client"` al guardar sus datos de perfil. La aplicación y las reglas impiden que se asignen a sí mismos el rol de administrador.
El número de contacto se guarda en `propertyConfig/contact` y se usa en los enlaces de WhatsApp de la portada y las consultas de reserva.

## 🛠️ Personalización

### Colores y Diseño
Modificar variables CSS en `src/index.css`:
```css
:root {
  --primary: #6A1B9A;      /* Morado principal */
  --primary-light: #BB86FC; /* Morado claro */
  --secondary: #00838F;   /* Cian secundario */
  --success: #4CAF50;     /* Verde éxito */
  --error: #F44336;       /* Rojo error */
  --warning: #FFC107;     /* Amarillo advertencia */
}
```

### Agregar Nuevas Funcionalidades
1. Extender `src/services/firebase.js` con nuevos métodos CRUD
2. Agregar componentes en `src/components/`
3. Agregar páginas en `src/pages/`
4. Actualizar `src/App.jsx` con nuevos routes si es necesario

### Cambiar Fechas o Propiedades
- Los formatos de fecha están en `src/pages/calendar.jsx` y `src/pages/admin.jsx`
- Las propiedades de configuración (precio, reglas) se pueden añadir siguiendo el patrón existente

## 📦 ¿Qué se eliminó?

✅ **Eliminado completamente:**
- `app/` directorio (código Android Kotlin + Jetpack Compose)
- `build.gradle.kts` (build Android)
- `gradlew` y `gradlew.bat` (Android build scripts)
- `local.properties` (configuración Android SDK)
- `settings.gradle.kts` (configuración Android modules)
- `PROYECTO_RESUMEN.md` (documentación Android anterior)
- Cualquier archivo `.kt`, `.compose`, `.apk`, `.aab`

✅ **Mantenido:**
- Toda la estructura Web React + Vite
- Integración Firebase (Auth + Firestore)
- Diseño responsive y accesible
- Reglas de seguridad Firestore por rol
- Documentación actualizada

---

## 🎉 Bienvenido a la Versión Web

"El Rancho de Coco" ahora es accesible desde cualquier dispositivo con navegador web. Sin instalaciones, sin actualizaciones forzadas, simplemente entra a la URL y gestiona las reservas.

**¿Tienes preguntas?** Revisa la sección de Configuración Firebase o los Scripts Disponibles arriba.

Desarrollado con React, Firebase y Vite. ❤️