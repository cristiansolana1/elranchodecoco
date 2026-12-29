# Salón de Eventos El Rancho de Coco — Reglas de Negocio y Matriz de Precios

Documentación funcional y técnica para el desarrollo del calendario online de reservas.

---

## 1. Información General del Salón

* **Nombre comercial:** Salón de Eventos El Rancho de Coco
* **Ubicación:** Libertador General San Martín (Ledesma), Jujuy, Argentina
* **Instagram:** `@elranchodecoco.led`
* **Modalidad de alquiler:** Exclusivamente diurno en bloques de **6 horas** dentro de la franja de **09:00 a 21:00 hs**. *No se alquila de noche.*
* **Servicios incluidos:** Pileta, parrillas, parlantes con Bluetooth, Wi-Fi, baños (Damas y Caballeros) y servicio de limpieza previo y posterior.
* **No incluye / Restricciones:** No incluye vajilla (el cliente puede traer la suya o consultar por descartables). **Prohibido el ingreso de vidrio en la zona de pileta.**

---

## 2. Reglas de Negocio y Parámetros Base

### A. Valores Base y Moneda
* **Alquiler base (bloque 6 hs):** `$200 USD`
* **Limpieza fija:** `$20 USD` *(no sufre descuentos ni recargos por temporada o anticipación)*
* **Tipo de cambio:** Valor **promedio compra/venta del dólar oficial billete BNA** (`$1.630 ARS/USD` de referencia actual).
* **Frecuencia de actualización cambiaria:** **Todos los lunes** *(se toma el promedio de apertura o cierre hábil anterior y se mantiene fijo durante toda la semana hasta el lunes siguiente).*
* **Redondeo comercial:**
  * **Total de alquiler en ARS:** al múltiplo de **`$5.000`** más cercano (`MROUND(total, 5000)`).
  * **Hora extra opcional en ARS:** `20%` del valor-hora del alquiler del tramo en ARS, redondeado al múltiplo de **`$1.000`** más cercano.
* **Tope de piso (límite mínimo):** **`-50%`** sobre el alquiler base (`$100 USD` mínimo de alquiler + `$20 USD` limpieza fija = `$120 USD` total). *Ninguna combinación de descuentos puede perforar este piso.*

### B. Seña / Depósito de Garantía
* **Fechas regulares y feriados generales:** **`$50.000 ARS`** *(monto único que bloquea la fecha —no se reintegra en caso de cancelación— y al finalizar el evento funciona como garantía, reintegrándose si el salón queda en condiciones).*
* **Fiestas (24, 25 y 31 de diciembre / 1 de enero):** **`$100.000 ARS`** *(misma mecánica).*
* **Saldo restante:** `Total Alquiler (ARS) - Seña (ARS)`.

### C. Validez del Presupuesto
* **48 horas** para fechas estándar.
* **24 horas** para fechas con **alta demanda** (`<7 días` con 2+ consultas) y **Fiestas** (`24/12`, `25/12`, `31/12`, `01/01`).

---

## 3. Fórmulas de Cálculo

```text
Alquiler_USD = max(200 * Factor_Temporada * Factor_LeadTime, 100)
Total_ARS    = MROUND((Alquiler_USD + 20) * Dolar_Promedio_BNA, 5000)
Saldo_ARS    = Total_ARS - Seña_ARS
```

*Nota:* Para fechas de **Fiestas** (`24/12`, `25/12`, `31/12`, `01/01`), `Factor_LeadTime = 1.0` (no aplica anticipación).

---

## 4. Matriz de Precios Dinámica

*(Valores en ARS calculados con Dólar BNA `$1.630` y redondeo al múltiplo de `$5.000` más cercano)*

### A. Temporadas y Fechas Especiales

| Categoría | Vigencia / Días | Ajuste s/ Base (`200 USD`) | Alquiler USD | Total USD *(c/ limp.)* | Total ARS | Seña ARS | Hora Extra ARS |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Súper Pico Fiestas** | 25/12 y 01/01 *(sin Lead Time)* | `+100%` | `$400` | `$420` | **`$685.000`** | `$100.000` | — |
| **Súper Pico Vísperas** | 24/12 y 31/12 *(cierre estricto, sin hs extra)* | `+75%` | `$350` | `$370` | **`$605.000`** | `$100.000` | No aplica |
| **Pico Verano** | Dic–Feb *(Vie–Dom y feriados)* | `+50%` | `$300` | `$320` | **`$520.000`** | `$50.000` | `$16.000` |
| **Verano Entre Semana** | Dic–Feb *(Lun–Jue no feriados)* | `+15%` | `$230` | `$250` | **`$410.000`** | `$50.000` | `$12.000` |
| **Temporada Media** | Mar–May / Sep–Nov *(todos los días)* | `0%` | `$200` | `$220` | **`$360.000`** | `$50.000` | `$11.000` |
| **Invierno Fin de Semana** | Jun–Ago *(Vie–Dom y feriados)* | `-25%` | `$150` | `$170` | **`$275.000`** | `$50.000` | `$8.000` |
| **Invierno Entre Semana** | Jun–Ago *(Lun–Jue no feriados)* | `-35%` | `$130` | `$150` | **`$245.000`** | `$50.000` | `$7.000` |
| **Tope de Piso Absoluto** | Límite mínimo acumulado | `-50%` | `$100` | `$120` | **`$195.000`** | `$50.000` | `$5.000` |

### B. Regla de Anticipación (*Lead Time*)
*No aplica a las fechas de Fiestas (24/12, 25/12, 31/12, 01/01).*

| Condición | Días antes del evento | Ajuste s/ tramo | Validez presupuesto |
| :--- | :---: | :---: | :---: |
| **Reserva anticipada** | `> 45 días` | **`-10%`** | 48 hs |
| **Ventana normal** | `7 a 45 días` | **`0%`** | 48 hs |
| **Alta demanda** | `< 7 días` con **2+ consultas** en la fecha | **`+10%`** | **24 hs** |
| **Último minuto (Findes)** | `< 7 días` sin consultas *(Vie–Dom / Feriado)* | **`-10%`** | 24 hs |
| **Último minuto (Semana)** | `< 7 días` sin consultas *(Lun–Jue no feriado)* | **`-15%`** | 24 hs |

---

## 5. Calendario de Feriados y Fiestas 2027

Todos los feriados nacionales se equiparan a tarifa de **Fin de Semana** de su temporada correspondiente.

| Fecha | Día | Feriado / Celebración | Categoría Aplicada | Total ARS | Seña ARS |
| :--- | :--- | :--- | :--- | :---: | :---: |
| **01/01/2027** | Viernes | Año Nuevo | Súper Pico Fiestas *(+100%)* | `$685.000` | `$100.000` |
| **08/02/2027** | Lunes | Carnaval | Pico Verano *(+50%)* | `$520.000` | `$50.000` |
| **09/02/2027** | Martes | Carnaval | Pico Verano *(+50%)* | `$520.000` | `$50.000` |
| **24/03/2027** | Miércoles | Día Nacional de la Memoria | Temporada Media *(0%)* | `$360.000` | `$50.000` |
| **25/03/2027** | Jueves | Jueves Santo *(no laborable)* | Temporada Media *(0%)* | `$360.000` | `$50.000` |
| **26/03/2027** | Viernes | Viernes Santo | Temporada Media *(0%)* | `$360.000` | `$50.000` |
| **02/04/2027** | Viernes | Día del Veterano (Malvinas) | Temporada Media *(0%)* | `$360.000` | `$50.000` |
| **01/05/2027** | Sábado | Día del Trabajo | Temporada Media *(0%)* | `$360.000` | `$50.000` |
| **25/05/2027** | Martes | Revolución de Mayo | Temporada Media *(0%)* | `$360.000` | `$50.000` |
| **17/06/2027** | Jueves | Paso a la Inmortalidad Gral. Güemes | Invierno Finde *(-25%)* | `$275.000` | `$50.000` |
| **20/06/2027** | Domingo | Paso a la Inmortalidad Gral. Belgrano | Invierno Finde *(-25%)* | `$275.000` | `$50.000` |
| **09/07/2027** | Viernes | Día de la Independencia | Invierno Finde *(-25%)* | `$275.000` | `$50.000` |
| **16/08/2027** | Lunes | Paso a la Inmortalidad Gral. San Martín | Invierno Finde *(-25%)* | `$275.000` | `$50.000` |
| **11/10/2027** | Lunes | Día del Respeto a la Diversidad Cultural | Temporada Media *(0%)* | `$360.000` | `$50.000` |
| **22/11/2027** | Lunes | Día de la Soberanía Nacional | Temporada Media *(0%)* | `$360.000` | `$50.000` |
| **08/12/2027** | Miércoles | Inmaculada Concepción de María | Pico Verano *(+50%)* | `$520.000` | `$50.000` |
| **24/12/2027** | Viernes | Nochebuena *(cierre estricto)* | Súper Pico Vísperas *(+75%)* | `$605.000` | `$100.000` |
| **25/12/2027** | Sábado | Navidad | Súper Pico Fiestas *(+100%)* | `$685.000` | `$100.000` |
| **31/12/2027** | Viernes | Fin de Año *(cierre estricto)* | Súper Pico Vísperas *(+75%)* | `$605.000` | `$100.000` |

---

## 6. Lineamientos Técnicos para el Desarrollo Web

### A. Regla de Oro de la Interfaz (UI)
* **Ocultar cálculos internos:** El cliente final **nunca** debe ver porcentajes (`+50%`, `-15%`), fórmulas ni el valor del dólar BNA. Solo debe visualizar:
  * Fecha y bloque de 6 hs (09:00 a 21:00 hs)
  * Total alquiler en ARS (incluye limpieza)
  * Seña / Depósito de garantía y Saldo restante
  * Hora extra opcional (si aplica)
  * Validez del presupuesto (24 o 48 hs)
  * Ítems incluidos y restricciones (no incluye vajilla, sin vidrio en pileta, no se alquila de noche)

### B. Modelo de Datos Sugerido (JSON / Firestore / SQL)

#### 1. Configuración global (`settings`)
```json
{
  "baseRateUsd": 200,
  "cleaningFeeUsd": 20,
  "bnaRateArs": 1630,
  "bnaLastUpdated": "2026-12-28",
  "roundingMultipleArs": 5000,
  "extraHourRoundingArs": 1000,
  "minDiscountFloorFactor": 0.5,
  "depositRegularArs": 50000,
  "depositFiestasArs": 100000,
  "whatsappNumber": "5493886XXXXXX"
}
```

#### 2. Feriados y fechas especiales (`holidays`)
```json
{
  "date": "2027-02-08",
  "name": "Carnaval",
  "type": "FERIADO_NACIONAL",
  "allowExtraHour": true
}
```
*Tipos posibles:* `FERIADO_NACIONAL`, `FIESTA_VISPERA` (`+75%`), `FIESTA_PRINCIPAL` (`+100%`).

#### 3. Reservas y consultas (`bookings`)
```json
{
  "id": "res_001",
  "eventDate": "2027-01-16",
  "timeSlot": "09:00-15:00",
  "status": "CONFIRMED",
  "customerName": "Celina Abad",
  "customerPhone": "+5493886XXXXXX",
  "totalArs": 525000,
  "depositArs": 100000,
  "balanceArs": 425000,
  "extraHourArs": 16000,
  "quoteValidityHours": 48,
  "createdAt": "2026-12-28T10:00:00Z",
  "expiresAt": "2026-12-30T10:00:00Z"
}
```
*Estados posibles:* `INQUIRY` | `CONFIRMED` | `CANCELLED`.

### C. Estados del Calendario Online
* **Verde (Disponible):** Sin reservas confirmadas. Permite elegir bloque horario, ver presupuesto en vivo y solicitar reserva por WhatsApp.
* **Amarillo (Consultado / Alta demanda):** Tiene 1 o más consultas activas (`status = "INQUIRY"`). Permite seguir consultando *(si faltan `<7 días` y hay `2+` consultas, aplica `+10%` y validez `24 hs`)*.
* **Rojo (Reservado):** Tiene una reserva confirmada (`status = "CONFIRMED"`). Fecha bloqueada.

### D. Integración con WhatsApp
Botón de solicitud con enlace `https://wa.me/{numero}?text={mensaje_codificado}` conteniendo el presupuesto limpio (sin porcentajes, reglas ni cotización del dólar).

### E. Panel de Administración
* Actualizador semanal del dólar promedio BNA (cada **lunes**).
* Gestor de feriados (para sumar feriados locales/provinciales de Jujuy).
* Cambio rápido de estado de `INQUIRY` a `CONFIRMED` para bloquear la fecha en el calendario.