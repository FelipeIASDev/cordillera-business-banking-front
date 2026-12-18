# INC-88213 — Resultados obsoletos en la búsqueda de Movimientos

## Contexto

Fuente: registro del 28 de octubre de 2026, sección 4.1 del enunciado DS-FE-20261119-yq29. Los números de línea siguientes son los **01–40 del registro**, no números de un archivo TypeScript.

Cuenta `CTA-0042`, rango `2026-10-01` a `2026-10-28`, horas UTC-5. Tras escribir `PROVEE`, limpiar y pegar `NOMINA`, la tesorera ve pagos a proveedores y todo el mes. La mesa de ayuda atribuye el problema al backend (líneas 37–38).

Este análisis distingue el incidente histórico del código actual: no se dispone del código que produjo aquel registro, ni se afirma haber reproducido su heap o sus latencias en la aplicación entregada.

## Hipótesis

| Hipótesis | Contraste con evidencia | Conclusión |
|---|---|---|
| La API responde con movimientos de otra búsqueda. | La auditoría confirma que r06 coincide con `PROVE` y r08 con búsqueda vacía (39–40). | No respalda el diagnóstico para las respuestas implicadas. No es una auditoría de toda la API. |
| La UI acepta respuestas anteriores sin vincularlas al criterio vigente. | r06 y r08 reemplazan el resultado de r09 cuando el filtro visible ya es `NOMINA` (31–35). | Confirmada a nivel de comportamiento. |
| Se generan peticiones excesivamente frecuentes. | Cada carácter de `P` a `PROVEE` dispara una consulta en 3–4 ms (05–18), sin estabilización visible. | Confirmada la ráfaga; no se puede atribuir a ella exclusivamente el exceso de diez peticiones/s. |
| Hay problemas de ciclo de vida y memoria. | Cuatro suscripciones de scroll activas, cuatro montajes y heap 212 MB (36). | Evidencia de duplicación/retención preocupante; no prueba qué objeto retiene memoria ni la causa exacta de cada montaje. |

## Evidencia y secuencia temporal

| Líneas | Hecho registrado | Interpretación |
|---|---|---|
| 01–04 | r01, consulta vacía, muestra 200 filas de 3.140. | Carga inicial coherente. |
| 05–18 | `P → PR → PRO → PROV → PROVE → PROVEE`, r02–r07, entradas separadas aproximadamente 100 ms. | Una consulta por pulsación; incluso se consultan uno/dos caracteres, por debajo del mínimo contractual actual. |
| 15–16 | r02 llega después de escribir `PROVE`; se renderiza con ese filtro visible. | Primera sobrescritura observable con criterio diferente. |
| 19–21 | r03/r04 reciben 429, `retry_after_s=1`; r03 no se muestra al usuario. | Falta de comunicación/recuperación del error, no prueba de respuestas erróneas. |
| 22–25 | r05 se muestra con `PROVEE`; después r07 sí corresponde a ese criterio. | El orden de llegada gobierna el renderizado. |
| 26–31 | r08 busca vacío y r09 busca `NOMINA`; r09 termina en 377 ms y muestra 37 resultados. | El resultado correcto más reciente existe y se renderiza. |
| 32–33 | r06 (`PROVE`) termina en 8.161 ms y renderiza 200 filas con `NOMINA` visible. | Una solicitud anterior reemplaza la búsqueda actual. |
| 34–35 | r08 (vacía) termina en 3.817 ms y renderiza 200 filas con `NOMINA` visible. | Otra respuesta antigua reemplaza el resultado y explica “todo el mes”. |
| 36 | `heap_mb=212`, cuatro suscripciones de scroll, cuatro montajes. | Supera el presupuesto de 150 MB en ese registro; no es una medición de esta entrega. |
| 39–40 | r06/r08 contienen ítems que corresponden a sus propias consultas. | El problema observado es la asociación/renderizado en el frontend. |

Los 377, 3.817 y 8.161 ms son duraciones **de API del incidente**, no mediciones antes/después de la solución. El log muestra unos seis requests de búsqueda en menos de un segundo; no registra todo el tráfico de la sesión, por lo que no demuestra por sí solo el origen de los 429.

## Causa raíz

**La UI permite que una respuesta de un criterio anterior actualice la tabla mientras muestra un criterio más reciente.** Es una carrera entre solicitudes: gana la última respuesta que llega, no la última búsqueda del usuario.

Ráfagas sin estabilización y errores 429 ocultos agravan la experiencia. La duplicación de suscripciones/montajes es un problema adicional de ciclo de vida sugerido por el registro; no se puede identificar el operador RxJS antiguo, un listener concreto sin cleanup ni el objeto responsable del heap únicamente a partir del log.

Una conexión lenta puede hacer visible esta carrera, pero no justifica renderizar una respuesta bajo otro filtro. Limpiar caché o culpar a la red no resuelve esa asociación incorrecta.

## Diagnóstico de mesa de ayuda

**No coincido con “el backend devuelve resultados de otra búsqueda” para este caso.** r09 entrega `NOMINA`; r06 y r08 entregan sus propios criterios y después la UI los presenta como si fueran `NOMINA`. Las líneas 33/35 y 39/40 permiten localizar el defecto en el consumo/renderizado, no en la selección auditada de la API.

## Cómo lo previene la implementación actual

Flujo comprobado:

1. [MovementsPage](src/app/features/movements/presentation/movements-page.ts) escucha `valueChanges`; [MovementsFlow](src/app/features/movements/application/movements-flow.ts) recibe filtros y selección de cuenta.
2. `sameFilters` omite emisiones de filtros idénticos antes de invalidar la página.
3. Un cambio efectivo limpia página, cursor y resumen anterior; `requests.next(null)` desuscribe la consulta vigente **de inmediato**, también si el criterio nuevo es inválido.
4. El `switchMap` exterior cancela tanto la espera como la suscripción HTTP anterior. Solo búsqueda espera 250 ms con `timer`; cuenta, fechas y paginación no tienen ese debounce.
5. [MovementsHttp](src/app/features/movements/infrastructure/movements-http.ts) devuelve un observable frío de HttpClient; no introduce otra suscripción ni cachea respuestas.
6. Solo la respuesta de la suscripción vigente actualiza página, búsqueda aplicada y estado. El resumen es del filtro completo, no un agregado de filas viejas.
7. 429 muestra mensaje y bloquea el reintento manual con cuenta regresiva; no hay retry automático. 503 conserva recuperación manual. Ante 401 el flujo bloquea nuevas consultas y navega al aviso `/ingreso`.
8. Las suscripciones de formulario, consultas, cuentas y temporizador tienen `takeUntilDestroyed`. Una nueva carga de cuentas cancela la anterior. La tabla actual no registra listeners ni suscripciones de scroll.
9. [HighlightText](src/app/features/movements/presentation/highlight-text.ts) interpola texto y `<mark>`, sin `innerHTML`; descripciones de terceros no se interpretan como HTML.

Desuscribir evita que el consumidor acepte resultados obsoletos y cancela el transporte de HttpClient. No garantiza que un servidor remoto detenga el trabajo que ya recibió.

## Pruebas y alcance de la verificación

| Prueba existente | Evidencia aportada |
|---|---|
| [movements-page.spec.ts](src/app/features/movements/presentation/movements-page.spec.ts): escritura rápida | Solo el criterio estabilizado inicia una nueva petición. |
| Mismo archivo: búsqueda corta/limpieza, cambio de fechas/cuenta | Se cancela la suscripción anterior y se reinicia la selección/cursor. |
| Mismo archivo: respuestas antiguas | Comprueba `cancelled` en la anterior y renderizado de la nueva, no una respuesta real entregada a una conexión cancelada. |
| Mismo archivo: filtros idénticos | No hay petición extra ni pérdida del resultado vigente. |
| Mismo archivo: 429, 503 y 401 | Espera visible, recuperación manual y redirección/bloqueo tras vencimiento. |
| Mismo archivo: destrucción | Cancela HTTP pendiente; emisiones posteriores del formulario no consultan. |
| [banking-http.spec.ts](src/app/core/http/banking-http.spec.ts) | La desuscripción del adaptador cancela HTTP y los errores/headers se propagan sin reintentos ocultos. |
| [handlers.spec.ts](src/mocks/handlers.spec.ts) | Límite compartido de diez peticiones/s, errores del contrato y recorrido completo de 50.000 registros. |

En este cierre: `npm test` aprueba 130 pruebas en siete suites; lint y build aprueban. El chequeo adicional de tipos de specs falla con tres TS7006; se registra en [DECISIONES.md](DECISIONES.md). No se implementaron nuevas pruebas ni instrumentación durante el cierre documental.

## Riesgos residuales y comprobación siguiente

- No hay reproducción en navegador del incidente histórico ni comparación de tiempos antes/después. El número de pruebas no acredita <2 s ni ≤150 MB.
- MSW mantiene el dataset completo, generado/filtrado sincrónicamente; paginar el DOM no elimina ese coste. El recorrido Node no mide la pestaña.
- La espera de 429 se recorta a 60 s y se cancela al cambiar filtros; no es un bloqueo global. Puede permitirse otra consulta antes de lo solicitado por el servidor.
- El código actual no tiene scroll listeners, pero falta una prueba E2E repetida de navegación, destrucción y memoria retenida.
- Siguiente comprobación: recorrer Recaudo en octubre, alternar filtros/búsquedas y navegar repetidamente, con red efectiva de 1,5 Mbps y equipo equivalente a 4 GB; separar latencia HTTP, trabajo síncrono y renderizado, y registrar heap de toda la pestaña. Repetir en los navegadores exigidos.

Mitigaciones y prioridades completas en [RIESGOS.md](RIESGOS.md). No se afirma que el incidente esté verificado en producción.
