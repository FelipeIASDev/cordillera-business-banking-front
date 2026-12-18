# Cordillera Business Banking — DS-FE-20261119-yq29

Aplicación Angular 20 standalone para consulta bancaria con API simulada mediante MSW.

**Entrega parcial:** Movimientos está implementado funcionalmente; Transferencias solo tiene contratos, adaptador y simulación HTTP, **no formulario ni ruta**. No se completaron inactividad de sesión, auditoría de accesibilidad ni medición de rendimiento. No es una aplicación apta para operaciones bancarias reales.

## Documentación de entrega

- [DECISIONES.md](DECISIONES.md): decisiones, supuestos, estado por requisito de las Partes 1/2/3 y comprobaciones realizadas.
- [INCIDENTE.md](INCIDENTE.md): análisis con evidencia de INC-88213 y prevención implementada.
- [RIESGOS.md](RIESGOS.md): probabilidad, impacto, mitigación y prioridades.
- [GUIA-EXTENSION.md](GUIA-EXTENSION.md): pasos para agregar Extractos cuando se acuerde su contrato; no es una funcionalidad existente.

Horario informado: inicio **17/12/2026 22:36:25**, límite **18/12/2026 00:36:25**, UTC-5. El fin de Parte 1 y el cierre real están **pendientes de confirmar**; el límite no se usa como hora de finalización.

## Requisitos e instalación

- Entorno comprobado: **Node 20.20.2 y npm 10.8.2**.
- Navegador con JavaScript y Service Workers habilitados para la demo. Usar localhost o contexto seguro.
- Repositorio y lockfile; no hace falta backend para desarrollo.

Desde la raíz del proyecto:

```powershell
npm ci
npm start
```

Abrir `http://localhost:4200`. Si está ocupado: `npm start -- --port 4301`, y abrir ese puerto. Detener con `Ctrl+C`.

MSW inicia **antes** del bootstrap Angular e intercepta únicamente las rutas bancarias del mismo origen. No se necesitan credenciales reales, archivo `.env`, JSON generado previamente ni otro servidor.

Si falla el registro del worker, revisar permisos/contexto del navegador y que se sirva el archivo público generado de MSW. No deshabilitar seguridad ni borrar almacenamiento de otros sitios para resolverlo.

## Funcionalidades disponibles y recorrido

Rutas existentes:

| Ruta | Comportamiento |
|---|---|
| `/` | Redirige a `/movimientos`. |
| `/movimientos` | Selector, filtros, búsqueda, resumen y tabla paginada. |
| `/ingreso` | Aviso de sesión vencida; no es un login. |

No hay pantalla de Transferencias ni Extractos, menú entre funcionalidades o wildcard de rutas.

Para ver los datos históricos:

1. Entrar a Movimientos y seleccionar **Recaudo**, `CTA-0077`, número enmascarado `XXXX0981`.
2. Elegir **Desde `2026-10-01`** y **Hasta `2026-10-31`**. El filtro inicial usa los últimos 30 días inclusivos de la fecha local; en diciembre de 2026 muestra vacío legítimamente.
3. Ver el resumen de **50.000 movimientos** del filtro. La tabla recibe **50 filas por página**, no las 50.000 de una vez.
4. Buscar, por ejemplo, `PROVEEDOR`, `NOMINA`, `<CEDRO>` o la referencia `REF-CTA-0077-000001`. La búsqueda es literal y no distingue mayúsculas; necesita al menos tres caracteres o estar vacía.
5. Usar **Anterior/Siguiente** para recorrer cursores. Volver atrás solicita la página otra vez; no se guardan las filas de todas las páginas.

La tabla muestra fecha **contable**, descripción, referencia, valor y saldo con moneda. `Entrada +`/`Salida −` distinguen crédito/débito además del color. El resumen de cantidad/créditos/débitos es de **todo el filtro**, no de las filas visibles. El resaltado solo en descripción usa texto interpolado y `<mark>`, sin interpretar etiquetas del servidor.

### Estado y concurrencia

- Estados de carga, vacío, error y éxito; validación de fechas reales, orden y máximo de 92 fechas contables inclusivas.
- Cada cambio efectivo de cuenta/fechas/búsqueda cancela de inmediato la consulta anterior y reinicia cursor/página.
- Solo cambios de búsqueda esperan **250 ms**; cuenta, fechas, paginación y reintento no llevan debounce. Filtros idénticos no generan consulta.
- 503 muestra error y reintento manual. 429 muestra una cuenta regresiva que deshabilita el botón de reintento; usa `Retry-After` numérico con defecto 1 s y **tope 60 s**. Cambiar filtros cancela la espera: no es un bloqueo global.
- 401 bloquea nuevas consultas del flujo y navega a `/ingreso`.
- El formulario, HTTP y temporizadores se limpian con el ciclo de vida de la página.

## Comandos y verificación real

```powershell
npm test
npm run test:coverage
npm run lint
npm run build
npx tsc --noEmit -p tsconfig.spec.json
npm run generate:mock-data
```

| Comando | Función | Resultado en este cierre |
|---|---|---|
| `npm test` | **Comando único para todas las pruebas**: Angular/TestBed en jsdom y contratos MSW en Node. | **130/130, siete suites**, aprobado. |
| `npm run test:coverage` | Misma suite con reporte en `coverage`. No hay umbral de cobertura configurado. | Disponible; no reejecutado en este cierre ni porcentaje declarado. |
| `npm run lint` | Reglas de TypeScript, Angular y accesibilidad de templates; complejidad 10 y funciones de hasta 50 líneas. | Aprobado. |
| `npm run build` | Compilación optimizada de producción. | Aprobado. |
| `npx tsc --noEmit -p tsconfig.spec.json` | Chequeo independiente de tipos de pruebas. | **Falló con tres TS7006** en `_`, `filter`, `message` del caso parametrizado de fechas en [movements-page.spec.ts](src/app/features/movements/presentation/movements-page.spec.ts). Pendiente corregir sin relajar `strict`. |
| `npm run generate:mock-data` | Compila/ejecuta el generador y escribe datos sintéticos. | Disponible; no reejecutado en este cierre. No es necesario para iniciar la demo. |

Jest verifica comportamiento, no reemplaza el chequeo de tipos ni una prueba real de navegador. No hay suite E2E o auditoría automática de accesibilidad incluida. No se publica una cifra de cobertura no medida.

### Build y producción

Salida: `dist\cordillera-business-banking-front\browser`.

La configuración production reemplaza entornos/módulo MSW y excluye `mockServiceWorker.js`. Se verificó su ausencia en la salida. **Servir ese build sin una API `/v1` del mismo origen no ofrece la demo bancaria**. El host debe suministrar API, cookies, HTTPS, fallback SPA para rutas, CSP y políticas de caché; el repositorio no configura ese servidor.

## Arquitectura

```text
src/
  app/
    core/                         HTTP compartido y aviso de sesión
    shared/domain/                Account y helpers monetarios puros
    features/
      movements/
        domain/                   Movimiento y reglas puras de filtro
        infrastructure/           Query/página y adaptador HTTP
        application/              MovementsFlow: Signals + RxJS
        presentation/             Página, tabla y resaltado seguro
      transfers/
        domain/                   Tipos de transferencia y recibo
        infrastructure/           Request y adaptador, sin formulario
    app.config.ts                 Router, Zone y HttpClient/XSRF
    app.routes.ts                 Rutas lazy disponibles
  mocks/                          Generador, handlers y sesión sintética
  environments/                   MSW activado solo en desarrollo
scripts/                          Exportación CLI de fixtures
public/                           Worker MSW de desarrollo y favicon
```

Separación pragmática: el dominio no depende de Angular/MSW; presentación usa un flujo local y este usa adaptadores concretos de infraestructura. No hay puertos/repositorios abstractos, NgRx ni mappers de identidad. Standalone, TypeScript estricto y SCSS; Zone.js con coalescencia de eventos.

Cálculos monetarios con BigInt en unidades menores, contratos con strings de dos decimales. Identificadores permanecen strings para conservar ceros iniciales. Angular CDK 20 está instalado, pero **no se usa virtual scroll**.

Referencias: [flujo](src/app/features/movements/application/movements-flow.ts), [adaptador](src/app/features/movements/infrastructure/movements-http.ts), [dominio de filtros](src/app/features/movements/domain/movement-filter.ts), [dinero](src/app/shared/domain/money.ts), [configuración](src/app/app.config.ts). El README interno de Movimientos aún describe una fase anterior; el estado vigente es el del código y los documentos raíz.

## Contrato de la API simulada

Base `/v1`, mismo origen, JSON. Campos HTTP en español, símbolos/tests en inglés. No se agregaron endpoints de autenticación ni control del mock.

| Endpoint | Implementado |
|---|---|
| `GET /v1/cuentas` | Tres cuentas, números enmascarados, importes textuales, moneda y elegibilidad. |
| `GET /v1/cuentas/{id}/movimientos` | `desde`/`hasta` obligatorios; `q` opcional literal; cursor contextual; `limite` de 1–200, defecto 50; resumen completo y orden descendente. |
| `POST /v1/transferencias` | Request oficial, CSRF, UUID idempotente, validación, rechazos de saldo/tope/clave y recibos 201. **No se consume desde una pantalla todavía.** |

Ejemplo de consulta HTTP: `/v1/cuentas/CTA-0077/movimientos?desde=2026-10-01&hasta=2026-10-31`.

Cursor ligado a cuenta, rango, búsqueda normalizada y límite; no reutilizarlo con otro filtro. Es opaco para el consumidor, no cifrado ni una autorización.

### Dataset

[data.ts](src/mocks/data.ts) genera de forma determinista:

| Cuenta | Moneda | Movimientos |
|---|---|---|
| `CTA-0042` Operativa | COP | 3.140 |
| `CTA-0077` Recaudo | COP | 50.000 |
| `CTA-0105` Compensación | USD | 2 |

Todos corresponden a octubre de 2026. Timestamps pueden caer en el día UTC siguiente a su fecha contable. Los registros y totales son propios, no copias fila a fila del ejemplo.

La generación es perezosa por instancia, pero la primera consulta de cuentas ya crea el dataset completo; luego MSW conserva dataset y última selección en memoria. La presentación solo mantiene la página actual y cursores.

El CLI usa el mismo generador y escribe `out-tsc\mock-data\banking-data.json`, ignorado por Git. No se importa ese JSON en la app ni se almacena como estado bancario del navegador.

### Escenarios y limitaciones del mock

Controles exportados por [browser.ts](src/mocks/browser.ts) para desarrollo y usados programáticamente en [handlers.spec.ts](src/mocks/handlers.spec.ts); no hay panel visual ni endpoint adicional:

| Control de `BankingSimulation` | Efecto |
|---|---|
| `sessionExpired = true` | 401 con `SESION_VENCIDA` en cualquiera de los tres endpoints. |
| `serviceUnavailable = true` | 503; no procesa la transferencia. |
| `transferStatus = 'EN_PROCESO'` | Recibo sin modificar saldos/tope; no hay liquidación posterior automática. |
| `issueDynamicKey()` | Renueva clave sintética y ventana de validez. |
| `reset()` | Reinicia estado de simulación, saldos modificados, resultados y escenarios. |

Valores **públicos de prueba**, no credenciales: CSRF esperado `mock-csrf-token`; clave dinámica inicial `123456`, válida 60 s desde creación/reset y para una operación aceptada.

El POST exige `X-CSRF-Token` e `Idempotency-Key` UUID. Angular usa la cookie externa `XSRF-TOKEN` para el encabezado; **no la crea ni inyecta el fixture automáticamente**. Sin esa cookie, un POST del adaptador recibe 403 del mock. Los tests HTTP proporcionan el fixture en memoria o sustituyen el extractor.

Idempotencia memoriza resultados procesados 201/422 por llave, incluso si cambia el cuerpo del reintento. Simultáneos con la misma llave no duplican débito. Se pierde al recargar; la UI futura debe generar/conservar el UUID por intento lógico. En `APLICADA` solo se actualizan saldos/tope sintéticos: el histórico de octubre no cambia.

Los endpoints comparten una ventana móvil de diez admisiones por segundo y sesión sintética. Exceso: 429 con `Retry-After` en segundos. 429/503 tienen JSON `null` porque no se definió otro cuerpo; validaciones y rechazos usan los códigos del contrato. Instancias separadas no comparten estado ni simulan coordinación entre pestañas.

## Seguridad, evidencia y pendientes

- No hay manejo de tokens de autenticación en la app ni lectura de la cookie HttpOnly `__Host-sesion`. Las peticiones son relativas y usan cookies del mismo origen.
- El código propio no escribe cuentas/sesión/transferencias en localStorage, sessionStorage o IndexedDB ni en estado de navegación. Las URLs de API incluyen los parámetros que exige el contrato. No se auditó caché ni almacenamiento efectivo del host.
- Interpolación segura probada para descripciones con etiquetas; no es una auditoría de toda la seguridad.
- Parte 1 funcional implementada. Parte 2 pendiente salvo contratos/mock/adaptador. Parte 3 parcial: concurrencia, dataset y documentos disponibles, rendimiento real pendiente.
- No están implementados formulario de Transferencias, confirmación/recibo en UI, inactividad 4/5 min ni renovación de sesión.
- No se acreditaron WCAG 2.2 AA, Chrome/Edge/Firefox, CSP desplegada, primera fila <2 s a 1,5 Mbps ni memoria ≤150 MB. El idioma raíz sigue incorrectamente en inglés.
- Las pruebas recorren 50.000 registros por HTTP simulado en Node; **no miden el renderizado o memoria del navegador**. La sección 7 del enunciado exige revisión automática de accesibilidad y medición de la vista: ambas siguen pendientes.

Prioridades de continuación y criterios de cierre en [RIESGOS.md](RIESGOS.md); plan técnico en [DECISIONES.md](DECISIONES.md).

La copia local del enunciado y los prompts estaban en `.github`, carpeta ignorada/no versionada. Estos documentos recogen los contratos y límites necesarios para entender la entrega, pero no sustituyen el enunciado oficial ni asumen que esa copia se distribuya con un clon.
