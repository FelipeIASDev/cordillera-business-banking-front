# Decisiones de arquitectura

## Angular 20

- **Contexto:** El proyecto parte de Angular 20.3 y el reto requiere componentes standalone.
- **Alternativas consideradas:** Mantener Angular 20 o migrar a otra versión mayor.
- **Decisión:** Mantener Angular 20 y alinear CDK y herramientas de lint a esa versión.
- **Justificación:** Evita una migración ajena al alcance y mantiene compatibilidad con el CLI instalado.
- **Consecuencias:** Las dependencias Angular permanecen en la línea 20.
- **Trade-offs:** Se conserva el comportamiento y las limitaciones de Angular 20 hasta decidir una futura actualización.
- **Archivos relacionados:** `package.json`, `angular.json`.
- **Fecha:** Pendiente de confirmación.

## Arquitectura modular

- **Contexto:** Se preparan las funcionalidades futuras de consulta de movimientos y transferencias.
- **Alternativas consideradas:** Organización global por tipo técnico o por funcionalidad.
- **Decisión:** Usar `core`, `shared` y `features`, con límites separados para `movements` y `transfers`.
- **Justificación:** Mantiene juntas las responsabilidades de cada funcionalidad sin crear capas antes de tener comportamiento que las necesite.
- **Consecuencias:** Los módulos funcionales pueden incorporar presentación, aplicación, dominio e infraestructura cuando se implementen.
- **Trade-offs:** La estructura inicial documenta límites, pero no introduce implementaciones ni abstracciones vacías.
- **Archivos relacionados:** `src/app/core/README.md`, `src/app/shared/README.md`, `src/app/features/README.md`, `src/app/features/movements/README.md`, `src/app/features/transfers/README.md`.
- **Fecha:** Pendiente de confirmación.

## Standalone Components

- **Contexto:** El bootstrap y el componente raíz existentes usan Angular standalone.
- **Alternativas consideradas:** Migrar a módulos NgModule o conservar standalone.
- **Decisión:** Conservar standalone y el bootstrap actual.
- **Justificación:** Evita cambiar una configuración funcional y es coherente con Angular 20.
- **Consecuencias:** Providers y rutas se mantienen configurados en el nivel de aplicación.
- **Trade-offs:** Los componentes futuros deberán declarar explícitamente sus dependencias.
- **Archivos relacionados:** `src/main.ts`, `src/app/app.config.ts`, `src/app/app.routes.ts`.
- **Fecha:** Pendiente de confirmación.

## Signals y RxJS

- **Contexto:** El proyecto ya depende de RxJS y el componente raíz usa una señal local.
- **Alternativas consideradas:** Administrar todo el estado con RxJS, introducir una librería global o combinar APIs nativas.
- **Decisión:** Usar Signals para estado local y RxJS para operaciones y flujos HTTP.
- **Justificación:** Reutiliza dependencias presentes y evita añadir una solución global antes de necesitarla.
- **Consecuencias:** No se incorpora NgRx ni otra dependencia de estado.
- **Trade-offs:** La coordinación compleja entre funcionalidades deberá evaluarse cuando exista un caso concreto.
- **Archivos relacionados:** `package.json`, `src/app/app.ts`, `src/app/app.config.ts`.
- **Fecha:** Pendiente de confirmación.

## Jest

- **Contexto:** Las pruebas actuales usan Karma/Jasmine y el reto solicita Jest con Angular TestBed.
- **Alternativas consideradas:** Mantener Karma/Jasmine o migrar a Jest.
- **Decisión:** Usar Jest 30 con `jest-preset-angular`, `jest-environment-jsdom` y entorno jsdom.
- **Justificación:** Provee integración de TestBed y permite scripts independientes de cobertura.
- **Consecuencias:** Se reemplazan los paquetes y configuración Karma/Jasmine; las pruebas existentes se conservan.
- **Trade-offs:** La ejecución ya no usa un navegador Chrome real; pruebas que dependan de APIs de navegador deberán configurar sus mocks.
- **Archivos relacionados:** `package.json`, `package-lock.json`, `jest.config.js`, `setup-jest.ts`, `tsconfig.spec.json`, `src/app/app.spec.ts`.
- **Fecha:** Pendiente de confirmación.

## MSW

- **Contexto:** Se solicita preparar simulación de API sin inventar contratos ni respuestas bancarias.
- **Alternativas consideradas:** Simulación manual en servicios, servidor de mocks separado o interceptación en el navegador.
- **Decisión:** Preparar MSW 2 con worker de navegador y colección de handlers vacía; sustituir su runtime y excluir el worker estático en producción.
- **Justificación:** Deja lista la integración sin fijar formatos de respuesta no definidos y MSW 2 es compatible con Node 20 del entorno.
- **Consecuencias:** El worker solo se inicia durante desarrollo. Las rutas y respuestas se agregarán cuando se definan los contratos de API.
- **Trade-offs:** En este estado MSW no intercepta solicitudes hasta incorporar handlers.
- **Archivos relacionados:** `package.json`, `package-lock.json`, `angular.json`, `src/main.ts`, `src/environments/environment.ts`, `src/environments/environment.production.ts`, `src/mocks/browser.ts`, `src/mocks/browser.production.ts`, `src/mocks/handlers.ts`, `public/mockServiceWorker.js`.
- **Fecha:** Pendiente de confirmación.

## Angular CDK

- **Contexto:** Se prevé virtualización de movimientos en una fase posterior.
- **Alternativas consideradas:** Añadir CDK cuando se implemente la tabla o incorporarlo en la preparación inicial.
- **Decisión:** Instalar Angular CDK 20 sin implementar todavía componentes de virtualización.
- **Justificación:** Cumple la preparación solicitada y mantiene alineada su versión mayor con Angular.
- **Consecuencias:** La biblioteca queda disponible para la futura funcionalidad.
- **Trade-offs:** Incrementa las dependencias aunque todavía no se consuma desde la interfaz.
- **Archivos relacionados:** `package.json`, `package-lock.json`.
- **Fecha:** Pendiente de confirmación.

## ESLint

- **Contexto:** El proyecto no tenía linting configurado.
- **Alternativas consideradas:** Mantener compilación como única validación estática o añadir Angular ESLint.
- **Decisión:** Añadir Angular ESLint 20 con reglas recomendadas para TypeScript y templates, complejidad máxima 10 y métodos de máximo 50 líneas.
- **Justificación:** Integra validaciones de Angular, TypeScript y tamaño/complexidad de funciones en el comando del workspace.
- **Consecuencias:** `npm run lint` ejecuta la validación del código fuente.
- **Trade-offs:** Los límites definidos son reglas adicionales que pueden requerir cambios si una función legítima los supera.
- **Archivos relacionados:** `package.json`, `package-lock.json`, `angular.json`, `eslint.config.js`.
- **Fecha:** Pendiente de confirmación.
