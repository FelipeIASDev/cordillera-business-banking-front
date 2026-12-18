# Shared

Shared code must have a real consumer across feature boundaries. [Accounts](domain/account.ts) and [exact monetary conversion](domain/money.ts) are plain domain code without Angular or HTTP dependencies. Future reusable presentation elements may also live here; feature-specific UI remains in its feature.
