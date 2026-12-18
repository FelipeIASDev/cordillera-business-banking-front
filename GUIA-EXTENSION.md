# Guía de extensión — Pantalla Extractos

## Objetivo y límite

Esta guía explica una **extensión futura**, no implementada en la entrega. No existen ruta, componente, modelo, servicio ni handler de Extractos. El enunciado pide explicar la extensión, pero no define método, URL, parámetros ni respuesta de su endpoint: no se inventan aquí.

Los nombres `statements`, `StatementsPage`, `StatementsFlow` y `StatementsHttp` son propuestas en inglés para esa nueva capacidad; los textos de UI serán en español. No agregar la pantalla al reto actual sin aprobar su contrato.

## 1. Preparar y comprobar la base

Desde la raíz, en PowerShell:

```powershell
npm ci
npm test
npm run lint
npm run build
npx tsc --noEmit -p tsconfig.spec.json
```

Entorno comprobado: Node 20.20.2 y npm 10.8.2. No usar `--force` ni `--legacy-peer-deps`.

**Advertencia de la base:** Jest, lint y build pasan, pero el chequeo de tipos de specs falla con tres TS7006 en una prueba parametrizada de [Movimientos](src/app/features/movements/presentation/movements-page.spec.ts). Resolver ese tipado en un cambio separado, sin desactivar `strict` ni quitar pruebas, antes de exigir verde al nuevo trabajo.

Leer [DECISIONES.md](DECISIONES.md), [RIESGOS.md](RIESGOS.md) y [INCIDENTE.md](INCIDENTE.md). Para entender el código, seguir [página](src/app/features/movements/presentation/movements-page.ts) → [flujo](src/app/features/movements/application/movements-flow.ts) → [adaptador](src/app/features/movements/infrastructure/movements-http.ts) → [handlers](src/mocks/handlers.ts). El README interno de Movimientos quedó desactualizado; no usar su afirmación de “pantalla no implementada” como estado actual.

## 2. Acordar el nuevo contrato antes de escribir tipos

Obtener del responsable de API una especificación con:

| Dato por confirmar | Por qué se necesita |
|---|---|
| Método y ruta exacta bajo `/v1` | No reutilizar la ruta de Movimientos ni inventar `/extractos` como endpoint HTTP. |
| Parámetros, obligatoriedad y límites | No copiar los 92 días de Movimientos si Extractos no los exige. |
| Campos, tipos, moneda y fechas | No llamar `Movement` a un extracto si su semántica es distinta. |
| Formato de éxito y vacío | No asumir arreglo, PDF, URL de descarga o resumen. |
| Paginación/orden, si aplica | No introducir cursores u offsets por suposición. |
| Errores específicos y comunes | Mantener sesión y límite de uso del contrato; conocer validaciones propias. |
| Permisos, caché y tratamiento de información | Evitar exponer datos o persistirlos sin necesidad. |

Si la nueva capacidad sigue el mismo contrato base, conservar origen relativo, cookies del host, 401 → `/ingreso`, 429 con `Retry-After`, JSON y montos como texto. Si requiere descarga u otro formato, acordarlo explícitamente: **no está definido hoy**.

**Resultado esperado de este paso:** un contrato revisado y sus ejemplos sintéticos. Sin él, detener la implementación del transporte/modelos.

## 3. Ubicar cada responsabilidad

Referencia de organización existente en [features](src/app/features) y [shared](src/app/shared).

Crear bajo `src\app\features\statements` únicamente los archivos que el contrato/experiencia necesiten:

| Ubicación propuesta | Responsabilidad |
|---|---|
| `domain\statement.ts` | Tipos/conceptos propios de Extractos, sin Angular, HTTP ni MSW. Si solo existe DTO sin concepto independiente, no duplicarlo. |
| `infrastructure\statement.contracts.ts` | Request/query/respuesta exactos del nuevo endpoint, sin renombrar campos wire. |
| `infrastructure\statements-http.ts` | HttpClient y serialización de parámetros; devuelve observable frío, sin suscribirse ni mostrar UI. |
| `application\statements-flow.ts` | Coordinar selección, validaciones, consultas y estados locales que de verdad requiera la pantalla. |
| `presentation\statements-page.ts`, `.html`, `.scss`, `.spec.ts` | Componente standalone, controles, estados, semántica y pruebas de comportamiento. |
| Tests adicionales junto a la responsabilidad | Validación pura/adaptador si aparece comportamiento nuevo. |

No crear carpetas vacías, base services, un repositorio genérico ni interfaces vacías. La implementación actual permite que aplicación inyecte adaptadores concretos; introducir un puerto solo si hay una necesidad real de sustituibilidad.

- Reutilizar [Account](src/app/shared/domain/account.ts) y [AccountsHttp](src/app/core/http/accounts-http.ts) si Extractos necesita selector de cuenta.
- Reutilizar [money.ts](src/app/shared/domain/money.ts) si hay cálculos monetarios; no convertir importes a `number`.
- No importar `MovementsFlow` desde Extractos ni duplicar `Movement` con otro nombre.
- No mover un componente a `shared` por anticipación. Si surge un segundo uso real de [HighlightText](src/app/features/movements/presentation/highlight-text.ts), extraerlo con sus pruebas, preservando interpolación segura.

## 4. Crear tipos y adaptador HTTP mínimo

1. Traducir la especificación acordada a tipos `readonly`. Símbolos TypeScript en inglés; campos HTTP con los nombres exactos del servidor.
2. Si dominio y respuesta son iguales, reutilizar la forma; crear mapper solo cuando haya transformación real.
3. Usar [BANKING_API_PATH](src/app/core/http/banking-api.contracts.ts) y el método/ruta acordados; codificar identificadores de ruta y query con APIs apropiadas.
4. Seguir el patrón de [MovementsHttp](src/app/features/movements/infrastructure/movements-http.ts): observable frío de HttpClient, sin `subscribe`, retries ocultos o datos ficticios dentro del adaptador.
5. Mantener la configuración central de [app.config.ts](src/app/app.config.ts). No agregar tokens `Authorization`, leer `__Host-sesion` ni fabricar cookies. Las escrituras, si el nuevo contrato las incluye, usan XSRF central.
6. Agregar pruebas con `HttpTestingController`: método/URL/params exactos, payload y propagación de errores/cancelación cuando corresponda.

**Comprobación:** ninguna capa de dominio importa `@angular`, HttpClient o `src/mocks`. El adaptador no conoce componentes.

## 5. Agregar la simulación sin crear otro servidor

1. Crear datos deterministas exclusivamente sintéticos según el contrato nuevo; no usar cuentas personales ni datos reales. Ampliar [data.ts](src/mocks/data.ts) solo si pertenecen al dataset compartido; en otro caso usar un generador específico.
2. Agregar el handler al arreglo de [createBankingHandlers](src/mocks/handlers.ts). Recibirá la **misma** [BankingSimulation](src/mocks/simulation.ts), el mismo `origin` y las mismas políticas de sesión/disponibilidad/rate limit.
3. `requestFailure` es privado al módulo de handlers: dentro de ese archivo se puede reutilizar. Si el nuevo tamaño exige separar archivos, extraer ese helper con un propósito real y conservar sus pruebas; no importarlo como si ya fuera público ni copiarlo.
4. No instanciar una simulación por endpoint: eso separaría el límite de diez peticiones/s. Añadir a `reset()` la limpieza del estado nuevo si existe.
5. Si el endpoint pagina, calcular el resumen/total según su contrato y entregar solo la página solicitada. No asumir el cursor de Movimientos salvo que comparta exactamente su semántica.
6. Reutilizar errores JSON acordados, 401/429/503 comunes y fixtures en memoria. Si es un POST, incluir CSRF/idempotencia solo conforme al contrato aplicable.
7. Probar con `setupServer` en Node como [handlers.spec.ts](src/mocks/handlers.spec.ts): éxito, vacío, entradas inválidas, sesión, límite compartido y aislamiento entre instancias.

El patrón de [jest.config.js](jest.config.js) descubre specs bajo `src/mocks` en el proyecto `mock-api`; no hace falta levantar otro backend. [browser.ts](src/mocks/browser.ts) ya usa los handlers compartidos, y producción debe seguir excluyendo MSW.

## 6. Coordinar la pantalla sin repetir el incidente

1. Proveer el flujo desde el componente, como [MovementsPage](src/app/features/movements/presentation/movements-page.ts), para que no quede estado global de consultas.
2. Modelar únicamente los estados necesarios: carga, vacío, éxito y error; si hay filtros incompletos, un estado inicial/validación.
3. Signals exponen estado; RxJS controla HTTP. Cada criterio efectivo invalida inmediatamente la consulta vigente y la página anterior.
4. Usar `switchMap` o una estrategia equivalente para que solo la intención actual actualice la UI. Aplicar debounce solo si existe entrada textual rápida; no copiar 250 ms sin justificarlo.
5. Si hay debounce, **cancelar antes de esperar**. No colocar una espera que deje la petición vieja actualizando resultados.
6. Evitar emisiones de filtros idénticos. Si el contrato pagina, reiniciar cursor al cambiar criterios, conservar solo datos necesarios y pedir de nuevo al retroceder.
7. Suscripciones y temporizadores deben tener `takeUntilDestroyed`; no añadir `subscribe` por pulsación ni listeners sin cleanup.
8. Reaccionar al 401 y dejar de consultar; ofrecer recuperación controlada de 429/503. La política actual de 429 tiene deuda (tope de 60 s y reinicio por filtro): resolverla/acordarla, no copiarla como garantía global.

Los errores de sesión/429 actuales están dentro de `MovementsFlow`, no en un interceptor compartido. Si dos pantallas necesitan la misma política, extraer solo esa política con pruebas de ambos consumidores; no acoplar features ni transformar errores en respuestas vacías de éxito.

## 7. Construir presentación accesible

Si se usa Angular CLI, primero revisar la generación sin escribir archivos:

```powershell
npx ng generate component statements-page --path src\app\features\statements\presentation --standalone --style=scss --skip-tests=false --dry-run
```

Tras revisar la salida, repetir sin `--dry-run` cuando se apruebe implementar. Ajustar lo generado al patrón de imports y nombres real; no dejar tests triviales como única cobertura.

- Labels asociados, fieldset/legend cuando corresponda, títulos claros y textos de UI en español.
- Tabla/lista acorde a los datos definidos, con claves estables; no copiar columnas de Movimientos si no aplican.
- `role="status"` para estados no urgentes y errores anunciables; probar foco y teclado, no solo añadir atributos.
- Interpolar contenido del servidor; no `innerHTML`, `bypassSecurityTrustHtml` ni regex construidas con entrada del usuario para resaltar.
- No persistir cuentas, sesión ni datos sensibles en storage o navegación. Parámetros del endpoint solo según contrato.
- Verificar idioma del documento: actualmente [index.html](src/index.html) aún tiene `lang="en"` y debe corregirse para UI española.

## 8. Integrar la ruta y acceso

1. En [app.routes.ts](src/app/app.routes.ts), agregar una ruta lazy propuesta `extractos` con `loadComponent`, apuntando al componente real creado. Esa ruta de UI **no define la ruta HTTP**.
2. Mantener `/` → `/movimientos` y `/ingreso`; no cambiar comportamiento anterior.
3. Si se agrega navegación visible en [app.html](src/app/app.html), importar `RouterLink` en [App](src/app/app.ts); ahora solo importa `RouterOutlet`.
4. Probar acceso directo, recarga y regreso a Movimientos. El host productivo tendrá que servir el fallback SPA; el repositorio no incluye esa configuración.

## 9. Validar comportamiento y no funcionales

Pruebas en inglés, sin comentarios, siguiendo las suites existentes:

- Contrato HTTP de éxito/vacío/errores y parámetros exactos.
- Estados de pantalla, selección, filtros y paginación **solo si los exige el contrato**.
- Cambio de criterio durante petición, respuesta obsoleta cancelada, filtros idénticos, destrucción y ausencia de consultas posteriores.
- 401, 429 con espera y recuperación, 503; ausencia de reintentos infinitos.
- Contenido no confiable como texto y exactitud monetaria si aplica.
- Rate limit compartido entre el endpoint nuevo y los existentes.

Después de corregir la deuda inicial de specs:

```powershell
npm test
npx tsc --noEmit -p tsconfig.spec.json
npm run lint
npm run build
```

Para iterar solo en la nueva pantalla: `npm test -- --selectProjects angular --testPathPatterns statements`. Al terminar, ejecutar la suite completa para no romper Movimientos/Transferencias simuladas.

Además, revisar accesibilidad con herramienta automática y teclado/lector, y ejecutar Chrome, Edge y Firefox exigidos. Si hay volumen alto, medir red, primera fila, bloqueo y heap en equipo representativo. No presentar Jest como evidencia de WCAG o performance.

## 10. Cerrar documentación y revisión

Actualizar [README.md](README.md) con ruta/contrato y demo reales, [DECISIONES.md](DECISIONES.md) con alternativas y trade-offs nuevos, y [RIESGOS.md](RIESGOS.md) con limitaciones observadas. No registrar como implementado un paso que solo está en esta guía.

Checklist de revisión:

- [ ] Contrato aprobado, sin endpoints/campos inventados.
- [ ] Feature aislada, dominio puro, sin NgRx ni repositorios/mappers artificiales.
- [ ] Adaptador y MSW respetan el mismo contrato y sesión/límite compartidos.
- [ ] Cancelación inmediata, cleanup y estados coherentes.
- [ ] Ruta lazy y acceso a la pantalla funcionan sin romper rutas existentes.
- [ ] Pruebas/tipado/lint/build verificados y resultados anotados.
- [ ] Accesibilidad, navegadores y rendimiento medidos según el alcance nuevo.
- [ ] Solo datos sintéticos, sin persistencia sensible ni MSW en producción.

Con los datos actuales esta guía permite preparar el cambio, pero el primer paso funcional sigue siendo obtener el contrato de Extractos. No hay un endpoint existente al cual conectar una pantalla hoy.
