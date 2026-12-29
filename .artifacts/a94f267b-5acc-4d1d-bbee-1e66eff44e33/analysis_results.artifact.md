# Análisis e Implementación: Promedio Dólar Calculado en la Matriz de Precios

Este documento analiza cómo conectar el **Promedio Dólar Calculado** (actualizado automáticamente vía DolarAPI o manualmente en el panel admin) con las reglas de negocio descritas en [reglas_y_matriz_de_precios_el_rancho_de_coco.md](file:///E:/Proyectos/elranchodecoco/reglas_y_matriz_de_precios_el_rancho_de_coco.md).

---

## 1. Análisis de las Reglas de Negocio

Según la especificación oficial:
> **Fórmula de cálculo:**
> $$\text{Total\_ARS} = \text{MROUND}((\text{Alquiler\_USD} + 20) \times \text{Dolar\_Promedio\_BNA}, 5000)$$

Hasta ahora, el motor de precios ([pricingEngine.js](file:///E:/Proyectos/elranchodecoco/web-app/src/services/pricingEngine.js)) utilizaba un valor estático (`bnaDollarRate: 1630`) definido en `CONFIG_BASE`.

Con la nueva funcionalidad implementada en el panel de administración, el **Promedio Dólar Calculado** se guarda en Firestore (`propertyConfig/dollar`). Para cumplir 100% con las reglas de negocio, el motor de precios debe consumir dinámicamente este valor en lugar de usar la constante fija.

---

## 2. Propuesta de Arquitectura de Integración

```mermaid
graph TD
    A[Admin Panel: DolarAPI] -->|Guarda| B[(Firestore: propertyConfig/dollar)]
    B -->|Lee| C[Calendar / Home View]
    C -->|Pasa bnaRate| D[pricingEngine.calcularPresupuesto]
    D -->|Aplica Fórmula & Redondeo| E[Presupuesto ARS Dinámico]
    E -->|Genera Link| F[WhatsApp con Precio Actualizado]
```

---

## 3. Plan de Implementación Técnica

### Paso 1: Cargar la Configuración del Dólar en el Calendario / Estado Global
En [calendar.jsx](file:///E:/Proyectos/elranchodecoco/web-app/src/pages/calendar.jsx), al cargar los datos iniciales, debemos obtener la configuración del dólar guardada por el administrador mediante `obtenerConfigDolar()`.

### Paso 2: Inyectar el Dólar Calculado en `calcularPresupuesto`
Modificar la llamada a `calcularPresupuesto(fechaObj)` pasando el `bnaRate` dinámico:
```javascript
const tasaDolarActiva = dolarConfig?.promedioCalculado || CONFIG_BASE.bnaDollarRate;
presupuestoDia = calcularPresupuesto(fechaObj, { bnaRate: tasaDolarActiva });
```

### Paso 3: Actualizar el Motor de Precios por Defecto
En [pricingEngine.js](file:///E:/Proyectos/elranchodecoco/web-app/src/services/pricingEngine.js), permitir que `CONFIG_BASE.bnaDollarRate` pueda actualizarse en tiempo de ejecución cuando la app descargue los ajustes del administrador.
