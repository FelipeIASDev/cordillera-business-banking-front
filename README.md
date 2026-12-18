# Cordillera Business Banking

Angular 20 standalone application for DS-FE-20261119-yq29. It includes a movements screen, banking contracts, HTTP adapters and a development-only MSW API. Transfers remain an API simulation; their screen has not been implemented.

The [official statement](.github/instructions/enunciado-candidato.md) is the contract source. Architecture choices and explicit simulation assumptions are recorded in [DECISIONES.md](DECISIONES.md).

## Requirements and commands

Use Node compatible with Angular 20 (validated with Node 20.20.2) and npm.

```bash
npm ci
npm start
```

Open `http://localhost:4200`. MSW starts before Angular boots. Only same-origin banking requests are intercepted.

The root route opens `/movimientos`. The screen selects an account, displays its masked number and currency, and requests movements for the last 30 accounting dates (including today). Change both date inputs to `2026-10-01` and `2026-10-31` to see the historical mock data; a recent range correctly shows an empty state because the synthetic movements are from October 2026. Search by description or reference with at least three characters, or clear the search. Next/previous buttons follow opaque cursors without retaining every page in memory; the summary always comes from the API for the entire filter, not from the visible page.

Changing the account, dates or query cancels the previous movement request and resets pagination. An invalid range or short search is shown without issuing a new request. HTTP 429 and 503 show an error and offer manual retry. HTTP 401 navigates to `/ingreso`, which is only a session-expired notice, not an authentication implementation. Description highlighting renders text nodes and `<mark>`, never untrusted HTML. The historical dataset remains in MSW memory rather than the presentation.

```bash
npm test
npm run test:coverage
npm run lint
npm run build
npm run generate:mock-data
```

- `npm test` runs all tests: Angular TestBed in jsdom and MSW HTTP contracts in Node.
- `npm run build` creates a production build without the MSW implementation or public service worker.
- `npm run generate:mock-data` compiles the shared deterministic generator and writes synthetic JSON to `out-tsc/mock-data/banking-data.json`. This ignored output is not imported by the application or stored in the browser.

## API simulation

| Endpoint | Behavior |
|---|---|
| `GET /v1/cuentas` | Three accounts, masked numbers, decimal-string amounts and transfer eligibility. |
| `GET /v1/cuentas/{id}/movimientos` | Accounting-date filters, literal case-insensitive search, complete filter summary and opaque cursors. |
| `POST /v1/transferencias` | Field validation, CSRF, idempotency, balance/limit checks and dynamic-key scenarios. |

The [generator](src/mocks/data.ts) creates 3,140 movements for `CTA-0042`, 50,000 for `CTA-0077` and 2 USD movements for `CTA-0105`. Dates are in October 2026; timestamps represent UTC-5 accounting dates. Records are generated once, lazily, per simulation instance. Subsequent requests reuse them.

Movement queries require `desde` and `hasta`. For example:

`/v1/cuentas/CTA-0077/movimientos?desde=2026-10-01&hasta=2026-10-31`

The range includes at most 92 accounting dates. A nonempty `q` needs at least three characters; spaces and accents remain literal. Pages default to 50 records and accept integer limits from 1 to 200. A cursor belongs to one account, date range, normalized search and page size. Restart without a cursor when changing those parameters.

The browser worker and Jest's Node interceptor reuse [the same handlers](src/mocks/handlers.ts). A single [simulation instance](src/mocks/simulation.ts) represents one synthetic session; separate instances have isolated balances, request counters and idempotency results.

## Synthetic scenarios

These values are public test fixtures, not authentication credentials:

- Expected mock `X-CSRF-Token`: `mock-csrf-token`.
- Initial mock dynamic key: `123456`, valid for 60 seconds from instance creation/reset and for one accepted operation.
- Supply a UUID `Idempotency-Key` for each logical transfer attempt. Reuse it for retries, including retries after a lost response.
- `issueDynamicKey()` renews the synthetic key; `reset()` resets the synthetic session state.
- `sessionExpired` enables `401 SESION_VENCIDA`; `serviceUnavailable` enables 503.
- `transferStatus` defaults to `APLICADA`; `EN_PROCESO` returns a receipt without modifying balances or the daily limit.

These are controls on the development-only simulation object, not extra HTTP endpoints. The [browser module](src/mocks/browser.ts) exports its simulation instance for development integrations. The contract tests demonstrate every scenario without an authentication provider.

The application does not create an authentication cookie or inject a synthetic CSRF header. Angular uses the host-provided `XSRF-TOKEN` cookie and sends `X-CSRF-Token` on same-origin writes. Without that cookie, an Angular POST will correctly receive 403 from the mock. Direct mock consumers can supply the public fixture header in memory. A real deployment must supply the official session and XSRF cookies.

Successful applied transfers update only the synthetic account balances and daily limit. The historical October movement dataset is immutable. Pending transfers do not update balances and have no automatic completion lifecycle. Processed 201/422 outcomes are replayed by idempotency key, even if the later body differs. Validation, CSRF, session, rate-limit and availability failures are not processed transfers.

All three endpoints share a rolling window of 10 accepted requests per second for the synthetic session. Rejected excess requests return 429 with `Retry-After` in seconds. The mock returns JSON `null` for 429 and 503 because their error bodies are unspecified.

## Boundaries and remaining work

- Wire field names stay in Spanish to match the official contract; TypeScript symbols and tests use English.
- Domain types and exact monetary helpers do not depend on Angular or MSW.
- HTTP adapters return cold RxJS observables, preserve payload strings and propagate HTTP errors.
- No session/account/transfer state is written to browser storage or navigation URLs.
- There is no transfer screen, login flow, inactivity warning or automatic retry. The movements route navigates to a notice on HTTP 401.
- API tests cover the 50,000-record traversal; component tests cover filters, cancellation, cursor navigation and visible states. These tests do not establish the screen's two-second rendering or 150 MB memory targets.
- Browser accessibility, cross-browser behavior, CSP deployment, realistic network latency and the reference average response size still require end-to-end validation.
