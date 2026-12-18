import { http, HttpResponse } from 'msw';
import { BANKING_API_PATH, FieldError, ValidationError } from '../app/core/http/banking-api.contracts';
import { InvalidFilterError } from './movement-query';
import { BankingSimulation, TransferOutcome } from './simulation';
import { isIdempotencyKey, isTransferRequest, transferErrors } from './transfer-validation';

const HTTP_STATUS = {
  created: 201, badRequest: 400, unauthorized: 401, forbidden: 403,
  unprocessable: 422, tooManyRequests: 429, unavailable: 503,
} as const;

function requestFailure(simulation: BankingSimulation): Response | undefined {
  const failure = simulation.acceptRequest();
  if (failure === 'session-expired') {
    return HttpResponse.json({ codigo: 'SESION_VENCIDA' }, { status: HTTP_STATUS.unauthorized });
  }
  if (failure === 'unavailable') {
    return HttpResponse.json(null, { status: HTTP_STATUS.unavailable });
  }
  if (failure !== null) {
    return HttpResponse.json(null, {
      status: HTTP_STATUS.tooManyRequests, headers: { 'Retry-After': failure.retryAfter.toString() },
    });
  }
  return undefined;
}

function validationFailure(errors: readonly FieldError[]): Response {
  return HttpResponse.json<ValidationError>(
    { codigo: 'VALIDACION', errores: errors }, { status: HTTP_STATUS.badRequest },
  );
}

function transferResponse(outcome: TransferOutcome): Response {
  return typeof outcome === 'string'
    ? HttpResponse.json({ codigo: outcome }, { status: HTTP_STATUS.unprocessable })
    : HttpResponse.json(outcome, { status: HTTP_STATUS.created });
}

function movementResponse(simulation: BankingSimulation, accountId: string, url: string): Response {
  try {
    return HttpResponse.json(simulation.movements.query(accountId, new URL(url).searchParams));
  } catch (error: unknown) {
    if (error instanceof InvalidFilterError) {
      return HttpResponse.json(
        { codigo: 'FILTRO_INVALIDO', detalle: error.message }, { status: HTTP_STATUS.badRequest },
      );
    }
    throw error;
  }
}

function executeTransfer(simulation: BankingSimulation, body: unknown, key: string): Response {
  if (!isTransferRequest(body)) {
    return validationFailure(transferErrors(body));
  }
  const account = simulation.accounts.find((item) => item.id === body.cuentaOrigenId);
  if (!account || !account.permiteTransferenciaTerceros || account.moneda !== 'COP') {
    return validationFailure([{ campo: 'cuentaOrigenId', mensaje: 'La cuenta no permite esta transferencia.' }]);
  }
  return transferResponse(simulation.transfer(body, account, key));
}

async function transferResponseFor(simulation: BankingSimulation, request: Request): Promise<Response> {
  if (request.headers.get('X-CSRF-Token') !== simulation.csrfToken) {
    return HttpResponse.json({ codigo: 'CSRF_INVALIDO' }, { status: HTTP_STATUS.forbidden });
  }
  const key = request.headers.get('Idempotency-Key');
  if (!isIdempotencyKey(key)) {
    return validationFailure([{ campo: 'Idempotency-Key', mensaje: 'La llave debe ser un UUID.' }]);
  }
  const previous = simulation.findOutcome(key);
  if (previous !== undefined) {
    return transferResponse(previous);
  }
  const text = await request.text();
  const completed = simulation.findOutcome(key);
  if (completed !== undefined) {
    return transferResponse(completed);
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch (error: unknown) {
    if (error instanceof SyntaxError) {
      return validationFailure(transferErrors(null));
    }
    throw error;
  }
  return executeTransfer(simulation, body, key);
}

export function createBankingHandlers(simulation: BankingSimulation, origin: string) {
  const endpoint = (path: string) => new URL(`${BANKING_API_PATH}${path}`, origin).href;
  return [
    http.get(endpoint('/cuentas'), () =>
      requestFailure(simulation) ?? HttpResponse.json(simulation.accounts),
    ),
    http.get(endpoint('/cuentas/:id/movimientos'), ({ request, params }) =>
      requestFailure(simulation) ?? movementResponse(simulation, String(params['id']), request.url),
    ),
    http.post(endpoint('/transferencias'), ({ request }) =>
      requestFailure(simulation) ?? transferResponseFor(simulation, request),
    ),
  ];
}
