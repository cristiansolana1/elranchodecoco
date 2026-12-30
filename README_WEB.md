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
# Configurar FIREBASE_SERVICE_ACCOUNT_KEY como variable de entorno antes de continuar.
npm run migrate:firestore-optimizations
firebase deploy --only hosting,firestore:rules,firestore:indexes
```

Antes de publicar esta versión, ejecutar la migración descrita abajo. La configuración publica `web-app/dist`, aplica las reglas de `firestore.rules`, los índices de `firestore.indexes.json` y redirige las rutas de React Router a `index.html`.

### Características Accesibles
- ✅ Calendario mensual interactivo
- ✅ Login/Registro con Firebase Authentication
- ✅ Reservas cargadas y asignadas por administración
- ✅ Vista de próximas reservas e historial de pagos para cada cliente
- ✅ Panel de administración (usuarios con `role: "admin"` en Firestore)
- ✅ Diseño responsive (móvil/desktop)

## 📁 Estructura del Proyecto

```
elranchodecoco/
├── package.json              # Scripts que delegan al proyecto web
├── firebase.json
├── firestore.rules
├── README_WEB.md
└── web-app/
    ├── package.json
    ├── .env.example
    ├── vite.config.js
    └── src/
        ├── App.jsx
        ├── services/
        │   └── firebase.js
        ├── components/
        │   └── Layout.jsx
        └── pages/
            ├── Home.jsx
            ├── MyBookings.jsx
            ├── admin.jsx
            ├── adminSettings.jsx
            ├── calendar.jsx
            ├── login.jsx
            └── register.jsx
```

## 🔐 Flujo Completo

1. **Acceso Inicial**: Usuario visita la URL desplegada
2. **Auth State**: Firebase verifica sesión existente o redirige a `/login`
3. **Role Detection**:
   - Perfil con `role: "admin"` → Accede a `/admin`
   - Los demás perfiles → Rol **CLIENTE** → Accede a `/calendar`
4. **Experiencia Personalizada**:
   - **Cliente**: Consulta solo sus reservas asignadas, pagos e historial
   - **Admin**: Carga y asigna reservas, informa pagos y gestiona su estado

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
- Clientes: solo pueden READ las reservas asignadas a su UID y sus pagos
- Admin (`users/{uid}.role == "admin"`): puede crear/asignar y actualizar reservas, además de registrar pagos
- Reservas y pagos no se eliminan para conservar el historial
- Fechas bloqueadas: solo admin puede crear/borrar

## 🚀 Despliegue en Vercel (Paso a Paso)

La configuración de Vercel en la raíz reescribe las rutas de React Router a `index.html`, de modo que enlaces directos como `/mis-reservas` funcionen al recargar la página. Mantén el directorio raíz del proyecto como raíz del proyecto en Vercel.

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
#    - Where do you want to build and output artifacts? web-app/dist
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
3. Crear/iniciar sesión con Google y completar sus datos de perfil
4. Consultar el calendario y las tarifas
5. Ver en "Mis Reservas" las reservas que el administrador haya asignado a su cuenta
6. Consultar el estado de cada reserva, los pagos registrados y el historial de reservas pasadas o canceladas

### Para Administradores
1. Iniciar sesión en la aplicación con la cuenta de Google que se promoverá a administrador.
2. En Firebase Console > Authentication, copiar su UID.
3. En Firestore, crear o editar `users/{UID}` y establecer `role` como `admin`.
4. En `/admin/ajustes`, indicar el número de WhatsApp de contacto con el código de país y guardar.
5. Cerrar y volver a iniciar sesión y acceder al panel `/admin`.
6. Buscar un cliente registrado, cargar una reserva y asignarla a su cuenta.
7. Registrar los pagos recibidos y actualizar el estado de la reserva; las reservas canceladas o finalizadas permanecen en el historial.

Los usuarios nuevos reciben `role: "client"` al guardar sus datos de perfil. La aplicación y las reglas impiden que se asignen a sí mismos el rol de administrador.
Los perfiles existentes se normalizan mediante una migración puntual antes del despliegue: `admin` conserva ese rol y cualquier otro valor pasa a `client`. El panel consulta solo perfiles con `role: "client"`.
El número de contacto se guarda en `propertyConfig/contact` y se usa en los enlaces de WhatsApp de la portada y las consultas de reserva.

### Migrar perfiles y resúmenes de pagos
La migración normaliza roles, añade `dateKey` a reservas históricas cuando puede inferirse y calcula `paidArs` desde las subcolecciones de pagos. Se ejecuta una vez antes del despliegue de la versión optimizada; lee todos los perfiles, reservas y documentos de pago, por lo que su costo inicial depende del volumen de datos. Ejecutarla en una ventana sin altas ni registro de pagos para evitar que una escritura concurrente deje un resumen desactualizado.

Configurar `FIREBASE_SERVICE_ACCOUNT_KEY` con el JSON de una cuenta de servicio autorizada para leer y actualizar Firestore. Confirmar que esa cuenta corresponde al mismo proyecto seleccionado con `firebase use` y ejecutar desde la raíz:

```bash
npm run migrate:firestore-optimizations
```

Después, desplegar reglas, índices y hosting con el comando de despliegue anterior. El script es idempotente y procesa los perfiles y reservas en lotes. No publicar la aplicación nueva hasta que termine correctamente; si falla, corregir el acceso o los datos y volver a ejecutarlo.

### Cargar y asignar una reserva
1. Iniciar sesión con una cuenta cuyo perfil en `users/{uid}` tenga `role: "admin"`.
2. Abrir `/admin` y usar **Cargar y asignar reserva**.
3. Seleccionar un cliente existente en Firestore, elegir fecha y horario de seis horas, ingresar el total y guardar.
4. La reserva se crea como `CONFIRMADA` y se asigna usando el UID del perfil. El bloqueo público de disponibilidad se guarda en la misma transacción; contiene la fecha, no los datos personales del cliente.
5. Si la fecha ya está reservada o bloqueada, el panel impide crear la reserva.

Las cuentas de Firebase Authentication deben tener también un documento de perfil en `users/{uid}` para aparecer en el selector. Ejecuta la migración puntual descrita arriba para normalizar los perfiles existentes antes del despliegue.

### Registrar pagos y conservar el historial
- Desde **Pagos** en una reserva, administración puede registrar pagos parciales o completos, con fecha, medio y nota opcional.
- Cada pago se guarda en `bookings/{bookingId}/payments/{paymentId}` y actualiza transaccionalmente el resumen `paidArs` de la reserva. Los detalles de pagos se consultan solo al abrirlos.
- Los pagos se anotan manualmente; esta función no procesa cobros en línea.
- Al cancelar o finalizar una reserva, el documento y sus pagos permanecen. La reserva cancelada libera únicamente el bloqueo que le pertenece.
- El cliente consulta próximas reservas e historial en **Mis Reservas**. Las reglas permiten lectura solo al UID asignado o a administración; no permiten que el cliente cree, edite o elimine registros.
- Si existen reservas confirmadas anteriores a esta versión, revisar y sincronizar sus fechas en `blockedDates` antes del despliegue para que aparezcan como ocupadas en el calendario.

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