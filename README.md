# El Rancho de Coco

Aplicación web React y Vite para consultar disponibilidad, solicitar reservas y administrar el salón.

## Desarrollo local

```powershell
npm run install:web
Copy-Item web-app/.env.example web-app/.env.local
npm run dev
```

Completa `.env.local` con los valores Web de Firebase.

## Configuración de Firebase

1. Habilita Authentication con Google.
2. Crea una base Firestore.
3. Publica `firestore.rules`.
4. Configura el dominio autorizado de la aplicación en Firebase Authentication.

### Registrar al primer administrador

1. Inicia sesión en la aplicación con la cuenta de Google que usarás como administrador.
2. En Firebase Console > Authentication, copia el UID de esa cuenta.
3. En Firestore, crea o edita `users/{UID}` (usa el UID como ID del documento) y establece `role` como `admin`.
4. Cierra y vuelve a iniciar sesión en la aplicación. El resto de usuarios recibe `role: "client"` al completar su perfil y no puede cambiar ese rol desde la aplicación.

Asigna roles de administrador solo desde Firebase Console o desde un backend de confianza; nunca añadas una opción para hacerlo en el formulario público. Las reglas de Firestore usan este rol para autorizar operaciones.

La administración está restringida por el correo autenticado. Se recomienda migrar después a custom claims de Firebase Admin.

## Comandos

```powershell
npm run dev
npm test
npm run lint
npm run build
npm run preview
```

## Estructura

- `web-app/src/pages`: páginas públicas y administrativas.
- `web-app/src/services`: Firebase, autenticación y reglas de precio.
- `web-app/src/components`: layout y manejo de errores.
- `firestore.rules`: autorización y validación de documentos.