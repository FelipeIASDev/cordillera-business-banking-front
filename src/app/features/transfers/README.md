# Transfers

The [domain types](domain/transfer.ts) define supported transfer values and receipts. The [request contract](infrastructure/transfer.contracts.ts) and [HTTP adapter](infrastructure/transfers-http.ts) preserve the wire payload. A future application flow must generate one UUID per logical attempt and retain it for retries. No form, confirmation flow or application use case is implemented yet.
