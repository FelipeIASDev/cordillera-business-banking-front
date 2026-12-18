# Registro de decisiones — DS-FE-20261119-yq29

Inicio: pendiente de confirmación · Fin de la Parte 1: pendiente · Fin: pendiente

## Supuestos

| # | Supuesto | Por qué lo asumí | Qué cambiaría si es falso |
|---|---|---|---|
| S-01 | El enunciado oficial es el archivo suministrado bajo `.github/instructions`. | `docs/enunciado-candidato.md` no existe; el usuario suministró el documento de igual nombre en otra ubicación. | Revisar diferencias contra el documento oficial actualizado, sin alterar su contenido. |
| S-02 | Cada instancia de MSW representa una sesión sintética en memoria, no autenticación real. | Confirmado por el usuario. JavaScript no debe leer ni fabricar la cookie HttpOnly de sesión. | Conectar la simulación al entorno que suministre una sesión real. |
| S-03 | El máximo de 92 días incluye ambas fechas contables. | Confirmado por el usuario ante la ambigüedad del contrato. | Ajustar únicamente el cálculo del intervalo y sus pruebas de borde. |
| S-04 | Una llave ya procesada devuelve el resultado original aunque cambie el cuerpo. | Confirmado por el usuario, conforme a la lectura literal del contrato. | Definir una política contractual distinta antes de introducir otro error. |
| S-05 | `EN_PROCESO` devuelve comprobante sin modificar saldos ni tope. | Confirmado por el usuario; el contrato no define reserva ni ciclo de liquidación. | Implementar los efectos especificados sin añadir endpoints por suposición. |
| S-06 | Los errores 429 y 503 pueden responder JSON `null`. | El enunciado exige JSON, pero no especifica campos para esos cuerpos. | Adoptar el cuerpo definido por el backend. |
| S-07 | Una cuenta desconocida o un cursor inválido son filtros inválidos; una llave UUID inválida es una validación. | Se reutilizan 400 y sus cuerpos documentados, en vez de inventar 404/409 u otros códigos. | Adaptar el mapeo cuando el backend defina esos casos. |
| S-08 | La prohibición de datos en URL se refiere a navegación/estado persistente, no a las rutas y query parameters HTTP exigidos. | El propio contrato usa el identificador de cuenta y filtros en la URL de la API. | Aclarar el transporte con el responsable del contrato. |

## Decisiones

### D-01 Mantener Angular 20
- **Tema:** stack
- **Contexto:** El proyecto existente y el reto usan Angular 20.
- **Alternativas consideradas:** Mantener la versión evita migraciones; actualizar el major permite otras capacidades, pero agrega riesgo ajeno a esta fase.
- **Decisión:** Conservar Angular 20 y CDK de la misma línea mayor.
- **Por qué:** Reutiliza el proyecto operativo.
- **Consecuencias y trade-offs:** No se incorporan capacidades de majors posteriores.
- **Dónde se ve:** [package.json](package.json), [angular.json](angular.json).

### D-02 Modularidad por funcionalidades
- **Tema:** arquitectura
- **Contexto:** Movimientos y transferencias comparten cuentas, pero sus contratos y flujos son distintos.
- **Alternativas consideradas:** Capas técnicas globales facilitan localizar tipos; funcionalidades separadas concentran cambios y evitan acoplamiento transversal.
- **Decisión:** Usar `core`, `shared` y `features`; situar dominio e infraestructura donde ya tienen comportamiento. No crear capas application/presentation vacías.
- **Por qué:** Separa dependencias sin servicios base, repositorios genéricos ni interfaces artificiales.
- **Consecuencias y trade-offs:** Los futuros casos de uso incorporarán puertos específicos si los necesitan; no dependerán de HttpClient.
- **Dónde se ve:** [core](src/app/core), [shared](src/app/shared), [features](src/app/features).

### D-03 Conservar standalone
- **Tema:** arquitectura
- **Contexto:** El bootstrap existente ya usa componentes standalone.
- **Alternativas consideradas:** NgModules agregan agrupación explícita pero implican migración; standalone conserva el punto de composición actual.
- **Decisión:** Mantener standalone, providers y Router en la configuración de aplicación.
- **Por qué:** No hay una necesidad que justifique cambiar una configuración funcional.
- **Consecuencias y trade-offs:** Cada componente futuro declarará sus dependencias.
- **Dónde se ve:** [app.config.ts](src/app/app.config.ts), [main.ts](src/main.ts).

### D-04 Signals y RxJS sin store global
- **Tema:** patrón
- **Contexto:** Angular y RxJS ya están instalados; todavía no hay coordinación entre pantallas.
- **Alternativas consideradas:** Un store global centraliza estado pero agrega infraestructura; Signals locales y RxJS cubren estado y transporte sin otra dependencia.
- **Decisión:** Mantener Signals para estado local futuro y observables fríos para HTTP. No introducir NgRx.
- **Por qué:** Los adaptadores preservan la cancelación por desuscripción, útil para búsquedas futuras.
- **Consecuencias y trade-offs:** Debounce, descarte de resultados obsoletos y coordinación se implementarán con la pantalla, no en los adaptadores.
- **Dónde se ve:** [movements-http.ts](src/app/features/movements/infrastructure/movements-http.ts), [banking-http.spec.ts](src/app/core/http/banking-http.spec.ts).

### D-05 Jest con entornos separados
- **Tema:** pruebas
- **Contexto:** El proyecto inicial usaba Karma/Jasmine; los handlers MSW necesitan Fetch de Node y los componentes necesitan TestBed.
- **Alternativas consideradas:** Mantener Karma implica navegador para pruebas unitarias; ejecutar todo en jsdom exige polyfills para MSW; separar entornos usa las APIs nativas de cada contexto.
- **Decisión:** Jest con proyectos Angular/jsdom y mock-api/Node, dentro del mismo `npm test`. Conservar las pruebas raíz existentes.
- **Por qué:** Comparte handlers reales entre navegador y `setupServer`, probando solicitudes y respuestas, no métodos privados.
- **Consecuencias y trade-offs:** `until-async`, dependencia ESM de MSW, requiere transformación selectiva en el runner CommonJS con Node 20. Esto no altera el build.
- **Dónde se ve:** [jest.config.js](jest.config.js), [setup-jest.ts](setup-jest.ts), [handlers.spec.ts](src/mocks/handlers.spec.ts).

### D-06 MSW solo en desarrollo
- **Tema:** operación
- **Contexto:** La aplicación necesita una API simulada sin backend ni integración de autenticación.
- **Alternativas consideradas:** Simular dentro de servicios evita un worker pero omite la frontera HTTP; MSW intercepta el mismo tráfico de los adaptadores.
- **Decisión:** MSW 2 compatible con Node 20. Arrancar antes del bootstrap; reemplazar su módulo y excluir el worker público en producción.
- **Por qué:** Las capacidades de simulación no deben convertirse en una dependencia funcional de producción.
- **Consecuencias y trade-offs:** El entorno de desarrollo necesita Service Workers; la instancia solo intercepta su propio origen.
- **Dónde se ve:** [browser.ts](src/mocks/browser.ts), [browser.production.ts](src/mocks/browser.production.ts), [angular.json](angular.json).

### D-07 Preparar Angular CDK
- **Tema:** rendimiento
- **Contexto:** Se requerirá recorrer 50.000 movimientos sin miles de nodos DOM.
- **Alternativas consideradas:** Implementar virtualización propia permite control pero aumenta mantenimiento; CDK ofrece primitivas compatibles con Angular.
- **Decisión:** Mantener CDK 20 instalado sin implementar todavía una tabla.
- **Por qué:** La pantalla está fuera del alcance de esta fase.
- **Consecuencias y trade-offs:** La dependencia está preparada, pero no constituye una prueba de rendimiento.
- **Dónde se ve:** [package.json](package.json).

### D-08 Linting de Angular y TypeScript
- **Tema:** pruebas
- **Contexto:** La fase inicial no tenía linting.
- **Alternativas consideradas:** La compilación detecta errores de tipos pero no todas las prácticas; Angular ESLint también valida templates y complejidad.
- **Decisión:** Conservar las reglas recomendadas y los límites iniciales: complejidad 10 y 50 líneas por función.
- **Por qué:** Promueven funciones pequeñas y responsabilidades separadas; no se relajan para aceptar los nuevos handlers.
- **Consecuencias y trade-offs:** Algunos procedimientos requieren funciones auxiliares con propósito claro.
- **Dónde se ve:** [eslint.config.js](eslint.config.js), [handlers.ts](src/mocks/handlers.ts).

### D-09 Contratos exactos y adaptadores específicos
- **Tema:** arquitectura
- **Contexto:** Existen tres endpoints con montos e identificadores textuales.
- **Alternativas consideradas:** Duplicar DTO/modelo con mappers idénticos agrega mantenimiento; reutilizar formas iguales evita conversiones sin valor.
- **Decisión:** Tipos readonly y adaptadores específicos. Símbolos en inglés; campos wire en español según el contrato. Compartir Account; separar consulta, página y request de transferencia.
- **Por qué:** Preserva ceros iniciales y nombres oficiales sin crear abstracciones de persistencia.
- **Consecuencias y trade-offs:** No se crean validadores genéricos de respuestas ni clases para modelos sin comportamiento. Los tipos de cuenta/moneda no se cierran artificialmente a los ejemplos.
- **Dónde se ve:** [account.ts](src/app/shared/domain/account.ts), [movement.contracts.ts](src/app/features/movements/infrastructure/movement.contracts.ts), [transfer.contracts.ts](src/app/features/transfers/infrastructure/transfer.contracts.ts), [accounts-http.ts](src/app/core/http/accounts-http.ts).

### D-10 Dinero como texto y unidades menores exactas
- **Tema:** datos
- **Contexto:** El contrato exige dos decimales y no permite perder precisión.
- **Alternativas consideradas:** `number` decimal es simple pero puede redondear; una biblioteca decimal añade dependencia; `bigint` en unidades menores mantiene precisión para COP/USD.
- **Decisión:** Convertir texto validado a `bigint` solo para cálculos, y volver a texto para JSON.
- **Por qué:** No se necesita una dependencia adicional ni serializar BigInt.
- **Consecuencias y trade-offs:** Los helpers requieren exactamente dos decimales; el request de transferencia, adicionalmente, solo admite fracción `.00` y mínimo 1000 pesos.
- **Dónde se ve:** [money.ts](src/app/shared/domain/money.ts), [money.spec.ts](src/app/shared/domain/money.spec.ts), [transfer-validation.ts](src/mocks/transfer-validation.ts).

### D-11 Generación determinista y reutilizable
- **Tema:** datos
- **Contexto:** La cuenta recaudadora necesita exactamente 50.000 movimientos de octubre de 2026.
- **Alternativas consideradas:** Un JSON versionado es inmediato pero voluminoso; regenerar por petición repite trabajo; un generador puro compartido evita ambas desventajas.
- **Decisión:** Generar cuentas equivalentes a los ejemplos y movimientos propios con secuencias fijas. Crear 50.000 para Recaudo, 3140 para Operativa y 2 para USD. Inicializar una vez, de forma perezosa, por instancia.
- **Por qué:** Permite reproducir datos, saldos y pruebas, sin entregar todo el conjunto al consumidor.
- **Consecuencias y trade-offs:** MSW conserva el conjunto en memoria. El script de Node reutiliza el mismo generador y escribe solo datos sintéticos bajo `out-tsc`, ignorado por Git. Los saldos se reconcilian desde el saldo contable final; UTC-5 permite que fecha contable y timestamp UTC difieran.
- **Dónde se ve:** [data.ts](src/mocks/data.ts), [generate-mock-data.cjs](scripts/generate-mock-data.cjs), [tsconfig.mock-data.json](tsconfig.mock-data.json), [data.spec.ts](src/mocks/data.spec.ts).

### D-12 Cursor contextual y resumen del filtro completo
- **Tema:** rendimiento
- **Contexto:** La API pagina, pero el resumen representa todos los registros del filtro.
- **Alternativas consideradas:** Exponer offsets es simple pero no conserva contexto; guardar todos los cursores/consultas aumenta memoria; un token con contexto y último identificador evita estado ilimitado por cursor.
- **Decisión:** Cursor Base64URL con versión, filtro normalizado y último ID. Validar cuenta, fechas, búsqueda y límite. Reutilizar solo la última selección y su resumen; paginar después de agregar.
- **Por qué:** Evita duplicados y omisiones en el histórico estable y rechaza cursores de otro filtro.
- **Consecuencias y trade-offs:** El token es opaco por contrato, no cifrado ni firmado. No es un mecanismo de autorización. Las búsquedas literales siguen siendo un recorrido del conjunto; el generador ya entrega orden cronológico descendente.
- **Dónde se ve:** [movement-query.ts](src/mocks/movement-query.ts), [movement-catalog.ts](src/mocks/movement-catalog.ts), [handlers.spec.ts](src/mocks/handlers.spec.ts).

### D-13 Validación y errores explícitos
- **Tema:** datos
- **Contexto:** Los requests son datos desconocidos, y los errores deben mantener los formatos oficiales.
- **Alternativas consideradas:** Confiar en interfaces TypeScript no valida JSON; una biblioteca de schemas agrega dependencias; validadores pequeños cubren este contrato acotado.
- **Decisión:** Validar fechas reales, rango inclusivo, búsqueda mínima, límite entero, cursores y campos del POST. Reutilizar 400/401/403/422/429/503. Usar JSON null para errores sin cuerpo especificado.
- **Por qué:** Evita respuestas de éxito ante entradas inválidas y códigos adicionales no definidos.
- **Consecuencias y trade-offs:** Límite fuera de 1–200 se rechaza, no se recorta. NIT valida el formato, no un algoritmo de dígito verificador no solicitado. Espacios y acentos de búsqueda se conservan. Las descripciones con etiquetas permanecen texto; no se interpretan HTML ni regex.
- **Dónde se ve:** [transfer-validation.ts](src/mocks/transfer-validation.ts), [movement-query.ts](src/mocks/movement-query.ts), [banking-api.contracts.ts](src/app/core/http/banking-api.contracts.ts).

### D-14 Sesión sintética y XSRF de Angular
- **Tema:** seguridad
- **Contexto:** El host proporciona cookies HttpOnly/Secure/SameSite y un XSRF legible; la demo no tiene proveedor real.
- **Alternativas consideradas:** Fabricar autenticación contradice el contrato; exigir un proveedor bloquea la simulación; un contexto sintético aislado permite escenarios sin suplantar seguridad real.
- **Decisión:** Contexto en memoria confirmado por el usuario. Angular usa `XSRF-TOKEN` y `X-CSRF-Token`; no se crean cookies de autenticación, tokens de aplicación ni encabezados sintéticos automáticos.
- **Por qué:** El encabezado predeterminado de Angular es diferente al requerido. La cookie HttpOnly pertenece al host, no al cliente.
- **Consecuencias y trade-offs:** Los handlers comparan un fixture CSRF público de memoria. No verifican autenticación real ni atributos de cookies. Sin XSRF externo, un POST del adaptador recibe 403. El estado de vencimiento es un escenario explícito; aviso por inactividad y navegación 401 quedan para la fase de aplicación.
- **Dónde se ve:** [app.config.ts](src/app/app.config.ts), [simulation.ts](src/mocks/simulation.ts), [banking-http.spec.ts](src/app/core/http/banking-http.spec.ts).

### D-15 Idempotencia por sesión sintética
- **Tema:** patrón
- **Contexto:** Una conexión lenta no debe ejecutar dos transferencias, incluso con solicitudes simultáneas.
- **Alternativas consideradas:** Bloquear un botón no protege el transporte; persistir payloads expone información; memorizar resultados en memoria protege el mock sin guardar solicitudes.
- **Decisión:** Asociar 201/422 procesados a UUID dentro de la instancia. Reutilizar resultado aunque cambie el cuerpo, conforme a lo confirmado. Comprobar también después de leer el cuerpo asíncronamente.
- **Por qué:** La actualización de saldos y el registro del resultado son síncronos, sin un await entre ellos.
- **Consecuencias y trade-offs:** La recarga borra resultados. Fallos de sintaxis, validación, sesión, CSRF, disponibilidad o rate limit no procesan la operación. El adaptador recibe la llave del futuro flujo, que generará un UUID por intento lógico y lo reutilizará al reintentar.
- **Dónde se ve:** [simulation.ts](src/mocks/simulation.ts), [handlers.ts](src/mocks/handlers.ts), [transfers-http.ts](src/app/features/transfers/infrastructure/transfers-http.ts).

### D-16 Rate limiting compartido
- **Tema:** operación
- **Contexto:** El máximo es 10 solicitudes por segundo y sesión, no por endpoint.
- **Alternativas consideradas:** Contadores por endpoint excederían el límite agregado; una ventana fija permite ráfagas en sus bordes; una ventana móvil pequeña es simple y testeable.
- **Decisión:** Conservar timestamps de hasta 10 solicitudes admitidas en los últimos 1000 ms. Responder 429 con Retry-After entero en segundos.
- **Por qué:** Un reloj sustituible permite verificar exactamente el borde sin esperas reales.
- **Consecuencias y trade-offs:** Los excesos rechazados no prolongan la ventana. Todos los handlers de una instancia comparten el contador; no hay coordinación entre pestañas ni sesiones reales. No se agregan delays ni reintentos automáticos.
- **Dónde se ve:** [simulation.ts](src/mocks/simulation.ts), [handlers.spec.ts](src/mocks/handlers.spec.ts).

### D-17 Efectos acotados de transferencia
- **Tema:** datos
- **Contexto:** El mock debe verificar saldo, tope y clave sin implementar un sistema bancario.
- **Alternativas consideradas:** Un recibo estático no detecta doble débito; implementar un libro contable completo excede el reto; actualizar el estado mínimo permite pruebas de comportamiento.
- **Decisión:** En APLICADA, descontar disponible, contable y tope una sola vez. En EN_PROCESO no modificar saldos ni tope, como confirmó el usuario. Clave sintética de seis dígitos, válida 60 segundos y de un solo uso aceptado.
- **Por qué:** Permite comprobar reglas e idempotencia con efectos observables sin infraestructura adicional.
- **Consecuencias y trade-offs:** Prioridad de rechazo: saldo, tope, clave. El histórico de octubre es inmutable; no se agrega un movimiento por cada transferencia ni se simula liquidación posterior. Renovar la clave es un control del mock, no un endpoint.
- **Dónde se ve:** [simulation.ts](src/mocks/simulation.ts), [handlers.spec.ts](src/mocks/handlers.spec.ts).

### D-18 Movimientos paginados y filtros compartidos
- **Tema:** presentación y rendimiento
- **Contexto:** Una cuenta tiene 50.000 movimientos históricos; el contrato exige fechas contables de hasta 92 días y resumen de todo el filtro.
- **Alternativas consideradas:** Descargar todos los movimientos para filtrarlos en cliente rompe el límite de memoria; virtualizar 50 filas agrega complejidad sin beneficio; consultar una página por vez conserva el contrato.
- **Decisión:** Presentar la página actual, guardar únicamente cursores para volver atrás y usar el resumen entregado por la API. Iniciar con los últimos 30 días contables inclusivos. Compartir la validación pura de fechas y longitud de búsqueda entre la vista y MSW.
- **Por qué:** Las validaciones no divergen y nunca se agregan 50.000 registros a la vista. El rango inicial está acotado y puede producir un vacío legítimo porque los fixtures pertenecen a octubre de 2026.
- **Consecuencias y trade-offs:** Hay que seleccionar octubre de 2026 para ver el histórico sintético. Volver a una página solicita los datos de nuevo y puede recibir 429; los botones no intentan saltar a páginas sin cursor.
- **Dónde se ve:** [movements-page.ts](src/app/features/movements/presentation/movements-page.ts), [movements-flow.ts](src/app/features/movements/application/movements-flow.ts), [movement-filter.ts](src/app/features/movements/domain/movement-filter.ts), [movement-query.ts](src/mocks/movement-query.ts).

### D-19 Cancelación y renderizado seguro de Movimientos
- **Tema:** experiencia y seguridad
- **Contexto:** El incidente del enunciado muestra respuestas antiguas sobrescribiendo filtros recientes; las descripciones pueden contener etiquetas no confiables.
- **Alternativas consideradas:** Filtrar únicamente después de recibir la respuesta todavía permite sobrescrituras; guardar respuestas anteriores consume memoria; usar HTML para resaltar interpreta contenido no confiable.
- **Decisión:** Cancelar inmediatamente la consulta anterior al cambiar selección/filtros y usar `switchMap`. Resaltar coincidencias literales con segmentos interpolados y `<mark>`. La política de debounce, 429 y 401 se precisa en D-20 a D-22.
- **Por qué:** Solo la última selección puede actualizar el estado. No se interpreta `innerHTML`.
- **Consecuencias y trade-offs:** Cambiar filtros solicita de nuevo desde el primer cursor. El aviso `/ingreso` no equivale a login ni implementa cierre por inactividad.
- **Dónde se ve:** [movements-flow.ts](src/app/features/movements/application/movements-flow.ts), [highlight-text.ts](src/app/features/movements/presentation/highlight-text.ts), [session-expired.ts](src/app/core/session-expired.ts), [movements-page.spec.ts](src/app/features/movements/presentation/movements-page.spec.ts).

### D-20 Debounce solo para la búsqueda y deduplicación de filtros
- **Tema:** concurrencia
- **Contexto:** INC-88213 muestra una consulta por carácter (r02–r07, ~100 ms entre ellas) sin espera.
- **Alternativas consideradas:** `debounceTime` antes de `switchMap` deja viva la consulta anterior durante la espera; aplicar la espera a cuenta, fechas y paginación retrasa acciones discretas; `setTimeout` no es cancelable por el flujo.
- **Decisión:** La invalidación ocurre al instante en cada cambio (`requests.next(null)`); un `timer(250 ms)` dentro del `switchMap` espera únicamente cuando cambia la búsqueda. Cuenta, fechas, paginación y reintento consultan sin espera. `setFilters` ignora filtros idénticos a los vigentes.
- **Por qué:** Se conserva la cancelación inmediata y se evita una consulta por pulsación o por emisiones repetidas.
- **Consecuencias y trade-offs:** La respuesta a la escritura tarda 250 ms más; el valor es una constante sin medición con usuarios.
- **Dónde se ve:** [movements-flow.ts](src/app/features/movements/application/movements-flow.ts), [movements-page.spec.ts](src/app/features/movements/presentation/movements-page.spec.ts).

### D-21 Recuperación controlada ante 429
- **Tema:** errores
- **Contexto:** El incidente muestra 429 con `retry_after_s=1` y un error (r03) que el usuario no vio.
- **Alternativas consideradas:** Reintento automático (riesgo de bucles y más carga); ignorar `Retry-After`; `setTimeout`.
- **Decisión:** Mostrar el mensaje con la espera indicada por `Retry-After` (por defecto 1 s, máximo 60 s), deshabilitar el reintento manual con una cuenta regresiva basada en `timer`, cancelarla al cambiar filtros y aplicar lo mismo a la carga de cuentas.
- **Por qué:** Respeta al servidor sin reintentos infinitos y con estado visible.
- **Consecuencias y trade-offs:** El usuario espera aunque el límite haya expirado antes; cambiar un filtro reinicia la consulta y puede recibir otro 429.
- **Dónde se ve:** [movements-flow.ts](src/app/features/movements/application/movements-flow.ts), [movements-page.html](src/app/features/movements/presentation/movements-page.html).

### D-22 401 terminal y suscripciones acotadas
- **Tema:** sesión y ciclo de vida
- **Contexto:** Tras un 401 el flujo seguía aceptando filtros y reintentos; la carga de cuentas podía solaparse.
- **Alternativas consideradas:** Solo navegar a `/ingreso`; destruir el componente manualmente.
- **Decisión:** Un 401 marca la sesión como vencida, cancela consultas y cuenta regresiva, oculta los reintentos, ignora nuevos filtros y navega a `/ingreso`. La carga de cuentas cancela la anterior. Todas las suscripciones usan `takeUntilDestroyed`.
- **Por qué:** Evita consultas con sesión inválida y fugas como las del incidente (línea 36: 4 suscripciones de scroll y 4 montajes).
- **Consecuencias y trade-offs:** Recuperarse exige volver a entrar al módulo; no hay login real.
- **Dónde se ve:** [movements-flow.ts](src/app/features/movements/application/movements-flow.ts), [movements-page.spec.ts](src/app/features/movements/presentation/movements-page.spec.ts).

## Lo que dejé fuera y por qué

- Pantalla y formulario de Transferencias: la fase de Movimientos no implementa operaciones bancarias de presentación ajenas.
- Autenticación real, lectura de la cookie HttpOnly, persistencia de sesión y nuevos endpoints: contradicen el alcance.
- Aviso a los cuatro minutos y cierre a los cinco minutos de inactividad de usuario: requieren coordinación de sesión de aplicación, todavía ausente. La navegación a `/ingreso` en 401 solo muestra un aviso.
- Nuevos trackers, NgRx, dependencias de schemas o de dinero: no son necesarios para este contrato.
- Medición de 2 segundos, 150 MB, red de 1,5 Mbps, tamaño promedio de 0,9 KB por fila y accesibilidad en navegadores objetivo: las pruebas unitarias no acreditan esos límites.
- Horas de inicio/fin: no se inventan ni se equipara la infraestructura terminada con la Parte 1 completa.

## Verificación realizada

- Pruebas Angular de payloads, encabezado CSRF, filtros, cancelación y propagación de errores; se conservan las dos pruebas del componente raíz.
- Pruebas MSW mediante Fetch de los tres endpoints, 400/401/403/422/429/503, límites, fechas, búsqueda, texto no confiable y cursores cruzados.
- Recorrido HTTP de los 50.000 registros, sin IDs repetidos y con agregados monetarios completos; determinismo y reconciliación de saldos del generador.
- Reintentos concurrentes y con cuerpo distinto, expiración/uso único de clave, aislamiento de instancias y frontera temporal del rate limit.
- Ejecución del generador CLI, Jest, ESLint, TypeScript estricto de specs y builds de desarrollo/producción.
- Pruebas TestBed de selector, rangos, búsqueda, cancelación, resumen, cursores, errores y descripción con etiquetas como texto.
- Las pruebas Node y de componentes no son una auditoría de cookies reales, CSP, accesibilidad ni rendimiento medido de la UI.

## Si tuviera más tiempo

- Implementar el flujo de Transferencias y la coordinación de inactividad; medir el rendimiento y añadir virtualización solo si una página mayor la justifica.
- Verificar la API real y cerrar los supuestos de errores no detallados, sesión y estados de transferencia.
- Medir el recorrido con navegadores objetivo y recursos del enunciado; ajustar datos y carga para representar el tamaño de respuesta indicado.
- Ampliar pruebas end-to-end para sesión, CSP y accesibilidad automática una vez exista presentación.
