# El Rancho de Coco - Versión Web

Aplicación web responsive optimizada para celulares y escritorio para gestionar el alquiler de "El Rancho de Coco".

## Tecnologías Utilizadas

- **React 18** con React Router para navegación
- **Firebase** (Authentication + Firestore) como backend
- **Vite** como bundler de desarrollo
- **Tailwind CSS concepts** para diseño responsive

## Estructura del Proyecto

```
web-app/
├── package.json          # Dependencias y scripts
├── index.html           # Punto de entrada HTML
├── vite.config.js       # Configuración de Vite
├── src/
│   ├── main.jsx         # Renderizado de React
│   ├── App.jsx          # Componente raíz con routing
│   ├── index.css        # Estilos personalizados
│   ├── utils/           # Utilidades centralizadas (formatos, fechas)
│   │   ├── formatters.js
│   │   └── dateUtils.js
│   ├── services/
│   │   └── firebase.js  # Configuración e integración Firebase
│   ├── components/
│   │   ├── Layout.jsx   # Navbar + sidebar + outlet
│   │   └── profile/     # Componentes de perfil reutilizables
│   │       ├── UserProfileCard.jsx
│   │       └── EditProfileModal.jsx
│   └── pages/
│       ├── Login.jsx            # Pantalla de login
│       ├── Register.jsx         # Registro de nuevos usuarios
│       ├── Calendar.jsx         # Calendario principal (cliente)
│       ├── MyBookings.jsx       # Mis reservas y perfil con pestañas (Tabs)
│       ├── AdminDashboard.jsx   # Resumen y analítica financiera global
│       ├── AdminManagement.jsx  # Gestión y asignación de reservas
│       └── AdminSettings.jsx    # Ajustes, tarifas y cotización de dólar
└── README.md            # Esta documentación
```

## Flujo de Usuarios

### 1. Auth (Autenticación)
- Acceso en `/login` y `/register`
- Role detection: `admin@elranchodecoco.com` → Admin, demás → Cliente
- Persistencia de sesión con Firebase Auth

### 2. Calendar (Calendario - Cliente)
- Visita `/calendar` después de login
- Calendario mensual interactivo con marcadores de disponibilidad y precios en tiempo real.
- Al hacer clic en fecha disponible → formulario de presupuesto y reserva.

### 3. Mis Reservas y Perfil Cliente (`/mis-reservas`)
- **Navegación por Pestañas (Tabs):** Alterna fluidamente entre *Próximas reservas* e *Historial* optimizado para celulares.
- **Acciones Rápidas Directas:** Cada tarjeta de reserva incluye botones de acceso directo para consultar por WhatsApp con mensaje precargado y ver desgloses de pagos/saldos.
- **Edición de Perfil:** Modal estilo *Bottom Sheet* para actualizar nombre, apellido y número de WhatsApp.

### 4. Admin (Panel Administración)
- **Dashboard Financiero (`/admin/dashboard`):** Estadísticas globales e ingresos netos.
- **Panel de Reservas (`/admin`):** Creación, confirmación, cancelación y registro de pagos / devoluciones de seña.
- **Ajustes (`/admin/ajustes`):** Matriz de precios USD/ARS y sincronización con DolarAPI.

## Configuración Firebase

1. Crear proyecto en [console.firebase.google.com](https://console.firebase.google.com) y registrar una app Web.
2. Habilitar Authentication > Sign-in method > Google y agregar el dominio de la app en Authorized domains.
3. Crear una base de Firestore y publicar las reglas de `../firestore.rules`.
4. Copiar `web-app/.env.example` a `web-app/.env` y completar las variables de configuración.

## Scripts Disponibles

```bash
# Instalar dependencias
npm install

# Iniciar servidor de desarrollo
npm run dev

# Construir para producción
npm run build

# Ejecutar pruebas unitarias
npm test -- --run
```
