# INC-88213 — Resultados de búsqueda que no corresponden al filtro

## Contexto

Los usuarios reportaron que la tabla de movimientos mostraba resultados de una búsqueda distinta a la escrita. El registro del enunciado muestra una sesión que escribe `PROVEE`, cambia a un criterio vacío y luego pega `NOMINA`. Mesa de ayuda concluyó que el back-end devolvía resultados de otra búsqueda.

## Hipótesis

1. El back-end devuelve datos de otra consulta.
2. El front-end renderiza respuestas fuera de orden sin descartar las de criterios anteriores.
3. El front-end acumula suscripciones y montajes sin liberar recursos.

## Evidencia

- Se envía una consulta por carácter (`P`, `PR`, `PRO`, `PROV`, `PROVE`, `PROVEE`; r02–r07) con unos 100 ms entre ellas, sin espera previa.
- r03 y r04 recibieron 429 con `retry_after_s=1`; el error de r03 no se mostró al usuario (línea 20).
- r02 se renderizó con el filtro en pantalla `PROVE` (línea 16) y r05 con `PROVEE` (línea 23).
- r09 (`NOMINA`, 37 resultados) fue el último criterio (línea 31). Después r06 (`PROVE`, 8161 ms) llegó en la línea 32 y r08 (vacía, 3817 ms) en la línea 34; ambas se renderizaron con `filtro_en_pantalla="NOMINA"` (líneas 33 y 35) y sobrescribieron los 37 resultados correctos.
- La auditoría de la API (líneas 39–40) indica que r06 y r08 fueron coherentes con sus propias consultas.
- La línea 36 registra `heap_mb=212`, `suscripciones_scroll_activas=4` y `montajes_tabla=4`.

## Causa Raíz

Defecto de front-end: las respuestas tardías de criterios anteriores actualizaban la tabla porque la consulta anterior no se invalidaba al cambiar el criterio. Adicionalmente, la ausencia de espera generó ráfagas que provocaron 429, y existían suscripciones y montajes duplicados sin limpieza.

## Diagnóstico de Mesa de Ayuda

No coincide con la evidencia: la auditoría demuestra que el back-end respondió correctamente a cada consulta. Lo incorrecto fue qué respuesta se mostró.

## Prevención

- Cancelación inmediata de la consulta vigente en cada cambio de criterio y `switchMap`, de modo que una respuesta antigua no pueda renderizarse.
- Espera de 250 ms solo para cambios de búsqueda y descarte de filtros idénticos.
- Mensaje visible con cuenta regresiva para 429 (`Retry-After`), sin reintentos automáticos.
- 401 terminal: se detienen consultas y se navega a `/ingreso`.
- Un único flujo por página y `takeUntilDestroyed`; las pruebas verifican destrucción y ausencia de consultas posteriores.

## Riesgos Residuales

- El extracto no permite atribuir los 429 solo a estas búsquedas ni identifica el operador de la implementación antigua.
- No se midió el uso de memoria (150 MB) ni el rendimiento en navegador; las pruebas unitarias no lo acreditan.
- Un cambio de filtro justo después de un 429 puede provocar otro 429.
