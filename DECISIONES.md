# Registro de decisiones — DS-FE-20261119-yq29
Inicio: 17/12/2026 22:36:25 (UTC-5) · Fin de la Parte 1: pendiente de confirmar · Fin: pendiente de confirmar

## Supuestos

Límite informado por el candidato: **18/12/2026 00:36:25 (UTC-5)**. No es la hora real de cierre. Ni los timestamps de los commits ni los de las validaciones permiten completar las dos horas pendientes.

Esta es una entrega incompleta del reto, no una declaración de cumplimiento integral. Las alternativas registradas explican las decisiones visibles en el código; no implican que se hayan construido o medido todas las opciones.

| # | Supuesto | Por qué lo asumí | Qué cambiaría si es falso |
|---|---|---|---|
| S-01 | La fuente oficial recibida es `enunciado-candidato.md`, disponible localmente en `.github/instructions`. | No existen las rutas `docs/enunciado-candidato.md` ni `docs/prompts` mencionadas en las instrucciones de trabajo. | Contrastar otra edición antes de cambiar contratos. `.github` está ignorado y no está versionado: estos documentos de cierre no dependen de que el evaluador reciba esa carpeta. |
| S-02 | Una instancia de MSW representa una sesión sintética en memoria. | Se confirmó durante el desarrollo; no hay proveedor real de sesión. JavaScript no debe leer una cookie HttpOnly. | Conectar el entorno del host sin convertir el mock en autenticación. |
| S-03 | Los 92 días máximos incluyen ambas fechas contables. | Interpretación confirmada durante el desarrollo. | Cambiar el cálculo y sus pruebas de borde, no el transporte de fechas. |
| S-04 | Repetir una llave procesada devuelve el resultado original aunque cambie el cuerpo. | Lectura literal de la idempotencia, confirmada durante el desarrollo. | Acordar el nuevo contrato antes de agregar un rechazo por conflicto. |
| S-05 | `EN_PROCESO` no modifica saldos ni tope. | No se especifica reserva ni liquidación; se confirmó este comportamiento del mock. | Incorporar las reglas de reserva/liquidación acordadas, sin inventar endpoints. |
| S-06 | Los cuerpos de 429 y 503 pueden ser JSON `null`. | El contrato exige JSON pero no define sus campos para esos errores. | Usar los cuerpos que defina el backend; conservar estados y `Retry-After`. |
| S-07 | Cuenta desconocida/cursor inválido son `400 FILTRO_INVALIDO`; UUID inválido es `400 VALIDACION`. | Permite rechazar entradas inválidas con las respuestas existentes, sin inventar 404/409. | Ajustar el mapeo cuando se especifiquen esos casos. |
| S-08 | La prohibición de datos en URL se aplica a la navegación y persistencia de estado; no elimina las URLs HTTP obligatorias del contrato. | `GET /v1/cuentas/{id}/movimientos` exige identificador y query parameters. | Resolver la contradicción con el responsable del contrato, no ocultar el transporte. |
| S-09 | Los datos son sintéticos y propios, no copias exactas de cada fila/total del ejemplo. | El enunciado pide generarlos con un script siguiendo los ejemplos. | Adoptar fixtures específicos si se vuelven criterios de aceptación. |
| S-10 | “Recientes” equivale a los últimos 30 días inclusivos según la fecha local del navegador. | El enunciado no fija la cantidad ni provee un reloj bancario. | Inyectar un calendario/reloj acordado si el host exige otra zona o corte contable. |

## Decisiones

### D-01 Mantener Angular 20
- **Tema:** stack
- **Contexto:** El proyecto inicial ya ejecutaba Angular 20 con Router, SCSS y TypeScript estricto.
- **Alternativas consideradas:** Mantenerlo conserva una base operativa, pero conserva su dependencia de actualizaciones; migrar a otro major/framework ofrece otras capacidades, pero consume el tiempo de 120 minutos en trabajo ajeno al flujo bancario.
- **Decisión:** Conservar Angular 20, TypeScript 5.9, RxJS 7 y npm con lockfile; CDK también de major 20.
- **Por qué:** Reduce el riesgo de migración y permite concentrarse en contratos y concurrencia.
- **Consecuencias y trade-offs:** Instalación reproducible con `npm ci`; no se añaden capacidades de otros majors. No hay `engines` ni archivo de versión de Node en el proyecto: el entorno comprobado es Node 20.20.2 y npm 10.8.2.
- **Dónde se ve:** [package.json](package.json), [package-lock.json](package-lock.json), [angular.json](angular.json).

### D-02 Modularidad por funcionalidades, sin capas artificiales
- **Tema:** arquitectura
- **Contexto:** Movimientos y Transferencias comparten cuentas, pero no la coordinación de sus pantallas.
- **Alternativas consideradas:** Capas técnicas globales centralizan archivos, pero dispersan cambios de una funcionalidad; features con puertos/repositorios para todo desacoplan más, pero agregan contratos sin una segunda implementación productiva.
- **Decisión:** Organizar `core`, `shared` y `features`; separar dominio puro, infraestructura HTTP, coordinación y presentación cuando existe comportamiento que lo requiere.
- **Por qué:** Da límites comprensibles sin servicios base ni mappers de identidad.
- **Consecuencias y trade-offs:** Es Clean Architecture pragmática, no inversión estricta de todas las dependencias: `MovementsFlow` usa Angular, Router y adaptadores HTTP concretos. Los componentes inyectan el flujo; el dominio no importa Angular ni MSW. Transferencias no tiene capas application/presentation vacías.
- **Dónde se ve:** [core](src/app/core), [shared](src/app/shared), [features](src/app/features), [MovementsFlow](src/app/features/movements/application/movements-flow.ts).

### D-03 Standalone, rutas lazy y composición explícita
- **Tema:** arquitectura
- **Contexto:** El arranque existente es standalone y la única pantalla bancaria disponible es Movimientos.
- **Alternativas consideradas:** NgModules agrupan dependencias, pero requieren cambiar el arranque; importar todas las pantallas de forma eager simplifica rutas, pero carga código antes de necesitarlo.
- **Decisión:** Mantener standalone y `loadComponent`, redirigir `/` a `/movimientos` y ofrecer `/ingreso` como aviso mínimo. Conservar Zone.js con coalescencia de eventos.
- **Por qué:** Reutiliza el punto de composición y separa los bundles de las vistas.
- **Consecuencias y trade-offs:** Cada componente declara imports. No se implementaron ruta de Transferencias, login, wildcard ni navegación entre funcionalidades. La aplicación no es zoneless.
- **Dónde se ve:** [main.ts](src/main.ts), [app.config.ts](src/app/app.config.ts), [app.routes.ts](src/app/app.routes.ts), [session-expired.ts](src/app/core/session-expired.ts).

### D-04 Signals locales y RxJS para efectos
- **Tema:** patrón
- **Contexto:** La coordinación es propia de una página, con filtros, peticiones cancelables y estados visuales.
- **Alternativas consideradas:** NgRx centraliza efectos y estado, pero añade infraestructura sin coordinación global actual; suscripciones por evento son directas, pero facilitan carreras y limpieza incompleta.
- **Decisión:** Un `MovementsFlow` provisto por componente, Signals para estado y un pipeline RxJS para consultas.
- **Por qué:** El ciclo de vida queda ligado a la página y la selección más reciente gobierna la respuesta.
- **Consecuencias y trade-offs:** No se conserva estado al salir y volver. El flujo coordina tanto transporte como errores/navegación; si varias pantallas necesitan políticas comunes, habrá que extraerlas deliberadamente.
- **Dónde se ve:** [movements-flow.ts](src/app/features/movements/application/movements-flow.ts), [movements-page.ts](src/app/features/movements/presentation/movements-page.ts).

### D-05 Jest con dos entornos
- **Tema:** pruebas
- **Contexto:** El runner inicial era Karma/Jasmine; TestBed necesita DOM y MSW necesita Fetch.
- **Alternativas consideradas:** Karma prueba en navegador real, pero añade ese requisito a cada ejecución; un único jsdom simplifica configuración, pero requiere adaptar las APIs de red de Node.
- **Decisión:** Jest 30 y `jest-preset-angular`, con proyectos Angular/jsdom y mock-api/Node bajo un solo `npm test`; conservar las dos pruebas raíz.
- **Por qué:** Prueba componentes con TestBed y los handlers compartidos mediante solicitudes HTTP interceptadas.
- **Consecuencias y trade-offs:** La transformación selectiva de ESM (`until-async`) es configuración adicional. jsdom no demuestra comportamiento en Chrome/Edge/Firefox, accesibilidad ni rendimiento; Jest tampoco sustituye `tsc` (véase D-23).
- **Dónde se ve:** [jest.config.js](jest.config.js), [setup-jest.ts](setup-jest.ts), [app.spec.ts](src/app/app.spec.ts), [handlers.spec.ts](src/mocks/handlers.spec.ts).

### D-06 MSW únicamente en desarrollo
- **Tema:** operación
- **Contexto:** No hay backend real; se requieren los tres endpoints sin simular datos en cada servicio Angular.
- **Alternativas consideradas:** Retornar `of(fixtures)` en servicios facilita empezar, pero omite HTTP y encabezados; MSW conserva la frontera, pero requiere Service Workers en navegador.
- **Decisión:** Iniciar MSW antes de Angular cuando `mocksEnabled` es verdadero. En producción reemplazar el módulo por un stub y excluir el worker público.
- **Por qué:** Los adaptadores consumen las mismas rutas relativas con o sin simulación.
- **Consecuencias y trade-offs:** La demo necesita localhost o contexto seguro y Service Workers habilitados. El build productivo necesita API del mismo origen; no es una demo bancaria autónoma. No se agregó latencia artificial ni proxy de backend.
- **Dónde se ve:** [main.ts](src/main.ts), [browser.ts](src/mocks/browser.ts), [browser.production.ts](src/mocks/browser.production.ts), [angular.json](angular.json).

### D-07 CDK preparado, sin virtualización implementada
- **Tema:** rendimiento
- **Contexto:** El volumen es de 50.000 movimientos, pero la API ya pagina.
- **Alternativas consideradas:** Virtualizar permite muchas filas cargadas con poco DOM, pero no reduce por sí sola el volumen descargado; paginar limita ambos, pero obliga a recorrer páginas.
- **Decisión:** CDK 20 quedó instalado en la fase inicial; la pantalla final usa páginas y no importa CDK.
- **Por qué:** Con 50 filas por respuesta, la virtualización no era necesaria para implementar la consulta acotada.
- **Consecuencias y trade-offs:** Queda una dependencia sin consumidor; debe justificarse con medición o retirarse en una revisión posterior. Instalarla no acredita cumplir rendimiento.
- **Dónde se ve:** [package.json](package.json), [movements-table.ts](src/app/features/movements/presentation/movements-table.ts).

### D-08 Linting de TypeScript y templates
- **Tema:** pruebas
- **Contexto:** La compilación sola no identifica todas las prácticas problemáticas ni errores básicos de templates.
- **Alternativas consideradas:** Solo TypeScript reduce herramientas, pero no cubre estilo/semántica Angular; ESLint recomendado cubre más casos, pero no sustituye pruebas ni auditorías.
- **Decisión:** Angular ESLint 20, reglas recomendadas y accesibilidad de templates; complejidad máxima 10 y 50 líneas por función, excluyendo líneas vacías y comentarios.
- **Por qué:** Hace visibles funciones extensas y variables sin uso sin crear un conjunto de reglas de negocio.
- **Consecuencias y trade-offs:** Los tests están divididos en grupos pequeños por la misma regla. El lint actual pasa, aunque las pruebas tienen un error de tipos; tampoco certifica WCAG.
- **Dónde se ve:** [eslint.config.js](eslint.config.js), [angular.json](angular.json), [movements-page.spec.ts](src/app/features/movements/presentation/movements-page.spec.ts).

### D-09 Contratos wire y adaptadores específicos
- **Tema:** arquitectura
- **Contexto:** Tres endpoints con identificadores y montos textuales; cuentas compartidas entre consultas y transferencias.
- **Alternativas consideradas:** DTO y modelo duplicados con mappers desacoplan cambios futuros, pero hoy serían idénticos; un cliente HTTP genérico reduce líneas, pero oculta diferencias entre contratos.
- **Decisión:** Tipos `readonly`, símbolos en inglés y campos HTTP en español; `AccountsHttp`, `MovementsHttp` y `TransfersHttp` devuelven observables fríos, sin suscribirse internamente.
- **Por qué:** Conserva nombres oficiales, ceros iniciales y cancelación por desuscripción.
- **Consecuencias y trade-offs:** No hay validación runtime de respuestas HTTP ni repositorios abstractos. Moneda/tipo de cuenta son strings abiertos, no enums limitados a los ejemplos. Los tipos no garantizan la forma de un backend real.
- **Dónde se ve:** [account.ts](src/app/shared/domain/account.ts), [movement.contracts.ts](src/app/features/movements/infrastructure/movement.contracts.ts), [transfer.contracts.ts](src/app/features/transfers/infrastructure/transfer.contracts.ts), [banking-http.spec.ts](src/app/core/http/banking-http.spec.ts).

### D-10 Dinero exacto sin coma flotante
- **Tema:** datos
- **Contexto:** El contrato exige texto con dos decimales; los totales no deben acumular redondeo.
- **Alternativas consideradas:** `number` es simple, pero no representa todos los decimales exactamente; una biblioteca decimal ofrece más operaciones, pero añade una dependencia innecesaria para estas sumas/restas.
- **Decisión:** Texto decimal en HTTP; `bigint` en unidades menores para cálculos; conversión explícita de vuelta a string.
- **Por qué:** Mantiene precisión incluso por encima del entero seguro de JavaScript.
- **Consecuencias y trade-offs:** Solo se aceptan dos decimales; no es un sistema multimoneda general. BigInt no se serializa en JSON. Las transferencias COP exigen `.00` y mínimo 1.000 pesos.
- **Dónde se ve:** [money.ts](src/app/shared/domain/money.ts), [money.spec.ts](src/app/shared/domain/money.spec.ts), [transfer-validation.ts](src/mocks/transfer-validation.ts).

### D-11 Datos propios y deterministas
- **Tema:** datos
- **Contexto:** Se necesitan 50.000 movimientos de Recaudo y un script reproducible, sin datos personales.
- **Alternativas consideradas:** Versionar un JSON grande agiliza la lectura, pero aumenta el repositorio; generar por petición evita estado, pero repite trabajo costoso.
- **Decisión:** Generador puro compartido por mock y CLI: 3.140 movimientos de Operativa, 50.000 de Recaudo y 2 USD, todos de octubre de 2026.
- **Por qué:** Permite verificar determinismo, IDs únicos, orden y reconciliación de saldos.
- **Consecuencias y trade-offs:** La primera lectura de cuentas también inicializa todo el dataset; luego se conserva en memoria. Fecha contable y timestamp difieren por UTC-5. El CLI escribe JSON sintético ignorado por Git; no se importa ese archivo en la app. El tamaño medio de 0,9 KB por fila no está reproducido ni medido.
- **Dónde se ve:** [data.ts](src/mocks/data.ts), [data.spec.ts](src/mocks/data.spec.ts), [generate-mock-data.cjs](scripts/generate-mock-data.cjs), [tsconfig.mock-data.json](tsconfig.mock-data.json).

### D-12 Cursor contextual y resumen global del filtro
- **Tema:** rendimiento
- **Contexto:** El resumen no corresponde solo a la página visible y los cursores no deben reutilizarse entre filtros.
- **Alternativas consideradas:** Offset público es simple, pero pierde el contexto; almacenar cada consulta/cursor facilita volver atrás, pero crece sin límite en el mock.
- **Decisión:** Cursor Base64URL con versión, contexto y último ID. Conservar solo la última selección y su resumen; agregar antes de paginar.
- **Por qué:** Permite recorrer el histórico estable sin duplicados y rechazar un cursor de otra cuenta, fecha, búsqueda o límite.
- **Consecuencias y trade-offs:** El cursor no está cifrado/firmado ni autoriza acceso. Cada filtro nuevo recorre el conjunto y agrega sincrónicamente; cada página busca el ID anterior. No se demostró el coste de estas operaciones en portátiles de 4 GB.
- **Dónde se ve:** [movement-query.ts](src/mocks/movement-query.ts), [movement-catalog.ts](src/mocks/movement-catalog.ts), [handlers.spec.ts](src/mocks/handlers.spec.ts).

### D-13 Validaciones de entrada y errores del contrato
- **Tema:** datos
- **Contexto:** Las interfaces TypeScript no validan JSON ni query parameters recibidos por el mock.
- **Alternativas consideradas:** Confiar en tipos reduce código, pero admite entradas inválidas; una librería de schemas reduce validadores manuales, pero incorpora otra dependencia para un contrato pequeño.
- **Decisión:** Validadores puros y acotados, reutilizando 400/401/403/422/429/503. Rechazar límites fuera de 1–200, fechas irreales, rango mayor de 92 días, búsqueda corta y campos de transferencia inválidos.
- **Por qué:** No convertir solicitudes inválidas en respuestas exitosas ni inventar códigos HTTP.
- **Consecuencias y trade-offs:** NIT valida formato, no algoritmo de dígito verificador no solicitado. La búsqueda es literal, insensible a mayúsculas, conservando espacios/acentos; no interpreta regex. Las políticas no especificadas quedan en los supuestos.
- **Dónde se ve:** [movement-filter.ts](src/app/features/movements/domain/movement-filter.ts), [movement-query.ts](src/mocks/movement-query.ts), [transfer-validation.ts](src/mocks/transfer-validation.ts), [handlers.ts](src/mocks/handlers.ts).

### D-14 Sesión sintética y XSRF del host
- **Tema:** seguridad
- **Contexto:** El host deja `__Host-sesion` HttpOnly/Secure/SameSite=Strict y `XSRF-TOKEN`; el cliente no maneja tokens de autenticación.
- **Alternativas consideradas:** Fabricar login/cookies en JavaScript facilita la demo, pero contradice el contrato; exigir autenticación real bloquearía la API simulada.
- **Decisión:** Simular sesión en memoria; configurar Angular con cookie `XSRF-TOKEN` y encabezado `X-CSRF-Token` para escrituras del mismo origen. No persistir cuentas, sesión ni transferencias con APIs de almacenamiento del navegador.
- **Por qué:** El encabezado predeterminado de Angular no coincide con el exigido. Una cookie HttpOnly no pertenece al código cliente.
- **Consecuencias y trade-offs:** El mock compara un fixture CSRF público, no autenticación real. Sin cookie externa, un POST Angular recibe 403; las pruebas sustituyen el extractor. No se auditaron cookies, caché HTTP ni políticas del host. La inactividad de cuatro/cinco minutos quedó pendiente.
- **Dónde se ve:** [app.config.ts](src/app/app.config.ts), [simulation.ts](src/mocks/simulation.ts), [banking-http.spec.ts](src/app/core/http/banking-http.spec.ts).

### D-15 Idempotencia en la simulación
- **Tema:** patrón
- **Contexto:** Un reintento por conexión lenta no debe duplicar el débito.
- **Alternativas consideradas:** Deshabilitar un botón protege solo la interacción, no la red; persistir payloads facilita recuperación, pero guarda datos sensibles y excede la simulación.
- **Decisión:** Guardar resultados 201/422 por UUID en memoria. Revalidar la existencia después de leer el cuerpo asíncronamente y actualizar saldo/resultado sin un `await` intermedio.
- **Por qué:** Los reintentos simultáneos de una llave devuelven el mismo resultado sin doble débito.
- **Consecuencias y trade-offs:** La recarga pierde los resultados; el Map no tiene TTL ni límite. Validación, sesión, CSRF, disponibilidad y rate limit no procesan la transferencia. La UI que genere/reutilice el UUID no está implementada.
- **Dónde se ve:** [handlers.ts](src/mocks/handlers.ts), [simulation.ts](src/mocks/simulation.ts), [transfers-http.ts](src/app/features/transfers/infrastructure/transfers-http.ts), [handlers.spec.ts](src/mocks/handlers.spec.ts).

### D-16 Rate limit compartido
- **Tema:** operación
- **Contexto:** El contrato admite diez peticiones por segundo y sesión, no diez por endpoint.
- **Alternativas consideradas:** Contadores por endpoint permiten exceder el límite agregado; ventana fija es sencilla, pero admite ráfagas en el cambio de ventana.
- **Decisión:** Ventana móvil de 1.000 ms con hasta diez admisiones compartidas; 429 y `Retry-After` entero en segundos al excederla.
- **Por qué:** El reloj sustituible permite verificar la frontera sin esperar tiempo real.
- **Consecuencias y trade-offs:** Las peticiones rechazadas por exceso no prolongan la ventana. No existe coordinación entre pestañas, procesos o sesiones reales; es un modelo de prueba.
- **Dónde se ve:** [simulation.ts](src/mocks/simulation.ts), [handlers.spec.ts](src/mocks/handlers.spec.ts).

### D-17 Transferencias simuladas con efectos mínimos
- **Tema:** datos
- **Contexto:** La API debe demostrar saldo, tope, clave e idempotencia sin construir un banco.
- **Alternativas consideradas:** Recibos estáticos son simples, pero no detectan doble débito; un libro contable completo modela más casos, pero excede el alcance de la simulación.
- **Decisión:** `APLICADA` descuenta disponible, contable y tope una vez; `EN_PROCESO` solo entrega recibo. Clave de seis dígitos, 60 segundos y un uso aceptado.
- **Por qué:** Permite probar efectos y rechazos observables con datos sintéticos.
- **Consecuencias y trade-offs:** Prioridad de rechazo: saldo, tope y clave. Histórico inmutable: no se agregan movimientos ni se liquida `EN_PROCESO`. Renovar clave/resetear son controles del mock, no endpoints. Nada de esto constituye el formulario de la Parte 2.
- **Dónde se ve:** [simulation.ts](src/mocks/simulation.ts), [transfer-validation.ts](src/mocks/transfer-validation.ts), [handlers.spec.ts](src/mocks/handlers.spec.ts).

### D-18 Movimientos paginados
- **Tema:** rendimiento
- **Contexto:** Recaudo contiene 50.000 registros; la pantalla necesita recorrerlos sin descargarlos todos al estado de presentación.
- **Alternativas consideradas:** Acumular todas las páginas permite scroll continuo, pero aumenta memoria; mostrar una página reduce memoria/DOM, pero requiere navegación explícita.
- **Decisión:** Mantener solo la página actual, lista de cursores para volver y resumen de la API. Usar 50 filas por defecto y últimos 30 días inclusivos al entrar.
- **Por qué:** Limita los registros en la vista y evita recalcular totales desde una página incompleta.
- **Consecuencias y trade-offs:** Volver atrás vuelve a pedir los datos; los cursores crecen con las páginas visitadas. Seleccionar octubre de 2026 para ver fixtures. MSW sí mantiene el dataset completo: no se afirma que toda la pestaña use memoria constante.
- **Dónde se ve:** [movements-flow.ts](src/app/features/movements/application/movements-flow.ts), [movements-page.ts](src/app/features/movements/presentation/movements-page.ts), [movements-table.html](src/app/features/movements/presentation/movements-table.html).

### D-19 Resaltado seguro y filas comprensibles
- **Tema:** seguridad
- **Contexto:** Las descripciones provienen de terceros e incluyen texto como `<ROBLE>`; la naturaleza no puede depender solo del color.
- **Alternativas consideradas:** `innerHTML` facilita insertar `<mark>`, pero interpreta datos no confiables; interpolación segmentada necesita algo más de código, pero conserva los datos como texto.
- **Decisión:** Segmentos calculados y `<mark>` con interpolación, coincidencia literal e insensible a mayúsculas. Mostrar moneda y etiquetas `Entrada +`/`Salida −` además de color.
- **Por qué:** Conserva las etiquetas literales y permite distinguir créditos/débitos sin interpretar HTML ni regex.
- **Consecuencias y trade-offs:** Se resalta la descripción, no la referencia, conforme al requisito. No hay formateo monetario local adicional ni auditoría completa de lectores de pantalla.
- **Dónde se ve:** [highlight-text.ts](src/app/features/movements/presentation/highlight-text.ts), [highlight-text.spec.ts](src/app/features/movements/presentation/highlight-text.spec.ts), [movements-table.html](src/app/features/movements/presentation/movements-table.html).

### D-20 Invalidación inmediata y debounce solo de búsqueda
- **Tema:** patrón
- **Contexto:** INC-88213 muestra consultas por carácter y respuestas obsoletas reemplazando el último criterio.
- **Alternativas consideradas:** `debounceTime` antes de cancelar reduce consultas, pero deja viva la anterior durante la espera; esperar también en cuenta/fechas retrasa acciones discretas. Un identificador de consulta descarta resultados, pero necesita controlar aparte la suscripción anterior.
- **Decisión:** Invalidar con `requests.next(null)` antes de cualquier espera; `switchMap` y `timer(250)` para búsqueda. Cuenta, fechas, paginación y reintento sin debounce; `sameFilters` omite valores idénticos.
- **Por qué:** Desuscribe inmediatamente y conserva solo la última intención, incluso si el filtro nuevo es inválido.
- **Consecuencias y trade-offs:** La búsqueda agrega 250 ms deliberados. No se usan operadores llamados `debounceTime`/`distinctUntilChanged`: la semántica se implementa con timer cancelable y comparación explícita. No se deduplica globalmente cualquier acción ni se acredita rendimiento con esta constante.
- **Dónde se ve:** [movements-flow.ts](src/app/features/movements/application/movements-flow.ts), [movements-page.spec.ts](src/app/features/movements/presentation/movements-page.spec.ts), [INCIDENTE.md](INCIDENTE.md).

### D-21 Recuperación manual y acotada de errores
- **Tema:** diseño
- **Contexto:** El incidente oculta un 429 y los usuarios necesitan saber cuándo reintentar sin generar bucles.
- **Alternativas consideradas:** Reintentar automáticamente puede recuperar errores breves, pero repite tráfico y requiere límites; permitir reintento inmediato da control, pero ignora la espera del servidor.
- **Decisión:** 429 visible y cuenta regresiva RxJS para el botón de reintento: `Retry-After` numérico redondeado hacia arriba, defecto 1 s y tope 60 s. 503 permite reintento inmediato manual. Cambiar criterios cancela la espera y reinicia la consulta.
- **Por qué:** Da recuperación explícita sin reintentos automáticos infinitos ni `setTimeout`.
- **Consecuencias y trade-offs:** El bloqueo no es global: cambiar filtros puede provocar otro 429. Un encabezado mayor de 60 s se recorta y permitiría reintentar antes de lo pedido; queda como riesgo, no cumplimiento integral. Otros errores de consulta usan un mensaje genérico, no el `detalle` del 400.
- **Dónde se ve:** [movements-flow.ts](src/app/features/movements/application/movements-flow.ts), [movements-page.html](src/app/features/movements/presentation/movements-page.html), [movements-page.spec.ts](src/app/features/movements/presentation/movements-page.spec.ts).

### D-22 401 terminal y limpieza por ciclo de vida
- **Tema:** patrón
- **Contexto:** Navegar sin bloquear permite iniciar consultas mientras se procesa la redirección; el incidente registra cuatro suscripciones de scroll activas.
- **Alternativas consideradas:** Solo navegar es sencillo, pero depende de que la navegación complete; un interceptor global coordina futuras pantallas, pero altera el alcance de todas las llamadas.
- **Decisión:** En el flujo de Movimientos, marcar sesión vencida, cancelar consultas/esperas, ocultar reintento y navegar a `/ingreso`. `takeUntilDestroyed` libera suscripciones; una carga de cuentas cancela la anterior.
- **Por qué:** Evita nuevas consultas desde ese flujo tras 401 y finaliza el trabajo al destruir la página.
- **Consecuencias y trade-offs:** No es política global de sesión ni limpieza de un formulario de transferencia inexistente. No hay listeners de scroll en esta tabla. La prueba de cancelación HTTP no demuestra limpieza de todas las APIs de navegador ni un presupuesto de memoria.
- **Dónde se ve:** [movements-flow.ts](src/app/features/movements/application/movements-flow.ts), [movements-page.ts](src/app/features/movements/presentation/movements-page.ts), [movements-page.spec.ts](src/app/features/movements/presentation/movements-page.spec.ts).

### D-23 Estrictez y validaciones independientes
- **Tema:** pruebas
- **Contexto:** Pasar Jest y compilar producción no garantiza que las pruebas tengan tipos correctos.
- **Alternativas consideradas:** Relajar `strict` permite compilar, pero oculta errores; mantenerlo y comprobar aplicación/specs separadamente deja visible la deuda.
- **Decisión:** Conservar `strict`, chequeos de Angular/templates y ejecutar `tsc` de specs como comprobación adicional al cierre.
- **Por qué:** La entrega debe diferenciar evidencia funcional, estática y no funcional.
- **Consecuencias y trade-offs:** Jest, ESLint y build pasan, pero `npx tsc --noEmit -p tsconfig.spec.json` falla actualmente con tres TS7006 (`_`, `filter`, `message`) en una prueba parametrizada. No se corrigió código en el cierre exclusivamente documental; no se declara tipado de pruebas aprobado.
- **Dónde se ve:** [tsconfig.json](tsconfig.json), [tsconfig.spec.json](tsconfig.spec.json), [movements-page.spec.ts](src/app/features/movements/presentation/movements-page.spec.ts).

### D-24 UI semántica sin afirmar conformidad
- **Tema:** diseño
- **Contexto:** Se exige WCAG 2.2 AA, teclado, lector de pantalla y tres navegadores.
- **Alternativas consideradas:** Controles personalizados dan más control visual, pero requieren recrear semántica; controles nativos facilitan interacción, pero no garantizan conformidad por sí solos.
- **Decisión:** Select, inputs con labels, fieldset/legend, tabla con caption/encabezados, estados con `role` y foco visible; textos de UI en español.
- **Por qué:** Es una base simple y comprobable para la consulta.
- **Consecuencias y trade-offs:** No se hizo revisión automática de accesibilidad ni matriz de navegadores. El documento raíz conserva `lang="en"` pese a la UI española: defecto pendiente. Tampoco se verificaron contraste, anuncios, foco tras errores/navegación ni CSP desplegada; no se declara WCAG.
- **Dónde se ve:** [movements-page.html](src/app/features/movements/presentation/movements-page.html), [movements-page.scss](src/app/features/movements/presentation/movements-page.scss), [movements-table.html](src/app/features/movements/presentation/movements-table.html), [index.html](src/index.html).

### D-25 Cerrar con alcance incompleto explícito
- **Tema:** proceso
- **Contexto:** El tiempo no alcanzó para completar las tres partes obligatorias.
- **Alternativas consideradas:** Añadir pantallas rápidas aparenta mayor cobertura, pero entrega flujos sin validación; estabilizar y documentar lo existente deja faltantes, pero permite continuar y evaluar con evidencia.
- **Decisión:** Entregar Movimientos, contratos/API simulada y control de concurrencia; documentar pendientes sin implementar negocio adicional en el cierre.
- **Por qué:** El enunciado permite entregar lo alcanzado, explicando faltantes y continuación.
- **Consecuencias y trade-offs:** La Parte 2 no está completada y la Parte 3 no acredita rendimiento. Riesgos y guía de Extractos son documentación, no capacidades nuevas. No se inventan horarios ni se confunde el límite con el fin.
- **Dónde se ve:** [README.md](README.md), [INCIDENTE.md](INCIDENTE.md), [RIESGOS.md](RIESGOS.md), [GUIA-EXTENSION.md](GUIA-EXTENSION.md).

## Lo que dejé fuera y por qué

### Estado frente al enunciado

“Completo” en esta matriz significa implementación funcional revisada y, cuando se indica, prueba automatizada existente. No significa aprobación de requisitos no funcionales ni de toda la parte.

| Parte / requisito | Estado | Evidencia y límite |
|---|---|---|
| 1 — Aplicación y API de los tres endpoints | Completo con supuestos documentados | Adaptadores, handlers y pruebas HTTP; el POST solo está disponible como infraestructura/simulación. |
| 1 — Selector y fechas contables recientes, máximo 92 días | Completo | Formulario de filtros y validación compartida; usa fecha local del navegador. |
| 1 — Búsqueda en descripción/referencia y resaltado en descripción | Completo | Búsqueda literal en mock, cancelación y texto interpolado seguro; pruebas de componente. |
| 1 — Tabla, naturaleza, moneda y resumen completo | Completo | Página actual y agregados del servidor; indicadores no basados solo en color. |
| 1 — Loading, empty, error; 401/429 y pruebas | Completo funcionalmente | TestBed/HTTP, reintento manual y `/ingreso` mínimo. Limitaciones del 429 en D-21. |
| 1 — README y comando único de pruebas | Completo | `npm test`; instrucciones en [README.md](README.md). Hora de fin de la parte pendiente de confirmar. |
| 2 — Contratos, POST simulado, CSRF e idempotencia | Parcial como preparación | Probados fuera de un formulario; no equivalen a completar la parte. |
| 2 — Formulario, validaciones cliente y errores junto al campo | Pendiente | No existen componente, ruta ni pruebas del formulario. Solo el mock valida los campos. |
| 2 — Confirmación, envío único desde UI, estado y comprobante | Pendiente | Hay tipos/recibos y protección en mock; no hay flujo de presentación ni generación de UUID en UI. |
| 2 — Sesión durante llenado, aviso a 4 min y cierre a 5 min | Pendiente | Solo se reacciona al 401 de Movimientos. No hay coordinación de inactividad. |
| 2 — WCAG 2.2 AA y Chrome/Edge/Firefox | Pendiente de verificación | Semántica básica en Movimientos; sin auditoría automática ni matriz de dos últimas versiones. Transferencias no existe. |
| 3 — Generar y recorrer 50.000 registros por API | Completo en pruebas de contrato | Recorrido de 250 páginas de hasta 200, IDs únicos y totales; no es una medición de la vista. |
| 3 — Recorrido/búsqueda en la vista sin cargar todas las filas | Parcial | Paginación de 50 y estado acotado; faltan mediciones de bloqueo, red y memoria de toda la pestaña. |
| 3 — Búsquedas concurrentes e incidente | Completo funcional/documentalmente | Cancelación inmediata, debounce, deduplicación, cleanup y [INCIDENTE.md](INCIDENTE.md), con límites de evidencia. |
| 3 — Riesgos y guía junior de Extractos | Completo documentalmente | [RIESGOS.md](RIESGOS.md) y [GUIA-EXTENSION.md](GUIA-EXTENSION.md); no se inventa el endpoint futuro. |
| Transversal — Primeras filas <2 s a 1,5 Mbps, pestaña ≤150 MB | Pendiente de medición | Dataset y paginación no prueban estos umbrales; sin jornada de conciliación medida. |
| Transversal — No persistir datos ni ponerlos en navegación | Implementado con validación parcial | Sin uso de storage en código propio ni filtros en Router; no se auditó caché/infraestructura del host. URLs de API obligatorias según S-08. |
| Transversal — Cookies y CSP sin scripts inline/eval | Parcial / pendiente de integración | Configuración XSRF, sin tokens de aplicación; no hay servidor/headers CSP ni verificación del host. |

Balance: **Parte 1 funcional implementada; Parte 2 pendiente salvo infraestructura previa; Parte 3 parcial por falta de medición no funcional. El reto completo no está terminado.**

### Exclusiones y motivos

- **Pendientes obligatorios por tiempo/priorización:** formulario de Transferencias, confirmación, errores por campo, protección desde la UI, manejo de inactividad, auditoría de accesibilidad, compatibilidad y medición de rendimiento. No se consideran fuera del alcance oficial.
- **Fuera del alcance oficial:** backend, login/proveedor real, despliegue cloud, diseño de alta fidelidad y endpoints adicionales. No se intentó leer `__Host-sesion` desde JavaScript.
- **No necesarios para el diseño actual:** NgRx, repositorio genérico, mappers de identidad, biblioteca decimal, scroll infinito y virtualización de una página de 50 filas. Revaluar con evidencia, no por aumentar capas.
- **Deuda reconocida:** errores TS7006 en specs; tope de espera 429 no contractual; `lang` incorrecto; generación/filtrado síncronos del mock; CDK sin uso; Map de idempotencia sin límite; documentación local histórica desactualizada.
- **Documentos de trabajo no entregables:** `.github` está ignorado por Git. No asumir que el evaluador dispone del enunciado/prompts locales. El [README de la feature Movimientos](src/app/features/movements/README.md) quedó en una fase anterior y aún dice que no hay presentación; usar el código y este cierre como estado vigente. No se modificaron esos archivos en este cierre de cinco documentos.

### Qué se verificó y qué no

Comprobaciones repetidas en este cierre sobre el código existente:

| Comando / revisión | Resultado | Qué no demuestra |
|---|---|---|
| `npm test` | **7 suites, 130 pruebas aprobadas**, dos proyectos Jest | No es E2E ni prueba de desempeño real. |
| `npm run lint` | **Aprobado** | No certifica tipos de specs ni WCAG. |
| `npm run build` | **Aprobado**, configuración production | No acredita API real, sesión ni CSP del despliegue. |
| `npx tsc --noEmit -p tsconfig.spec.json` | **Falló**, tres TS7006 en parámetros de prueba | Queda pendiente tipar el caso parametrizado sin relajar `strict`. |
| Revisión de salida productiva | Worker MSW público ausente; HTML generado usa scripts externos | No es auditoría de todas las rutas de ejecución ni de encabezados del servidor. |

Las pruebas existentes verifican filtros, rangos, cursores, cancelación/destrucción, estados, 401/429/503, texto no confiable, encabezados, payloads, errores de POST, idempotencia simultánea y recorrido completo del dataset con reconciliación monetaria. La prueba de respuesta antigua verifica que la suscripción se cancela y solo la nueva se renderiza; no entrega una respuesta real a un transporte ya cancelado.

`npm run test:coverage` y `npm run generate:mock-data` existen, pero no se volvieron a ejecutar en este cierre; no se publica un porcentaje de cobertura ni un resultado nuevo de esos comandos. No hay umbral de cobertura configurado. No se ejecutaron auditoría automática de accesibilidad, medición Performance/heap/red, matriz cross-browser, jornada prolongada ni E2E. No hay evidencia para afirmar <2 segundos, ≤150 MB o WCAG 2.2 AA.

## Si tuviera más tiempo

1. **Restaurar validación estricta completa:** tipar el caso parametrizado de specs y ejecutar Jest, lint, `tsc` y build; corregir `lang` a español y sincronizar el README interno de Movimientos.
2. **Completar Parte 2:** crear `TransfersFlow` de alcance local y formulario reactivo standalone, reutilizando los contratos/adaptador, cuentas elegibles y reglas oficiales. Separar edición, confirmación, envío y recibo. Un UUID por intento lógico, reutilizado ante respuesta perdida; bloquear envíos simultáneos, sin reintentar POST con una llave nueva automáticamente.
3. **Proteger el formulario y sesión:** mapear 400 a campos y 422 a mensajes comprensibles; no persistir datos ni clave; limpiar datos sensibles en finalización/salida/vencimiento. Coordinar actividad real, aviso a los cuatro minutos y cierre a los cinco con el host; no inventar un endpoint de renovación. Probar 401 durante llenado/envío y navegación fallida.
4. **Auditar accesibilidad y navegadores:** revisión automática de ambas pantallas y estados con una herramienta acordada, más teclado/lector/foco/contraste. Ejecutar Chrome, Edge y Firefox en las dos últimas versiones, guardando versiones y hallazgos.
5. **Medir Parte 3:** CTA-0077, octubre completo, caché fría/caliente, red efectiva 1,5 Mbps y recursos equivalentes a 4 GB. Separar arranque, generación/filtrado, inicio/respuesta HTTP y render; medir primeras filas <2 s y memoria de toda la pestaña ≤150 MB durante recorrido y búsquedas prolongadas. Incluir el promedio de 0,9 KB por fila en el escenario representativo, sin cambiar el contrato.
6. **Optimizar solo tras perfilar:** si bloquea generación/filtrado, precalcular fixtures o ejecutar ese trabajo fuera del hilo de UI; si el DOM es el coste, valorar CDK. Preservar paginación/cancelación y repetir el mismo escenario antes/después, sin delays que oculten bloqueos.
7. **Cerrar riesgos de integración:** acordar espera 429 sin recorte arbitrario, políticas compartidas entre pantallas, validación de respuestas reales, cookies/headers/cache y CSP en el host. Definir límites de memoria del mock/idempotencia sin modificar garantías contractuales por suposición.
8. **Ampliar con Extractos:** seguir [GUIA-EXTENSION.md](GUIA-EXTENSION.md) cuando exista su contrato. No añadir esa pantalla ni endpoint a este reto sin un requerimiento nuevo.
