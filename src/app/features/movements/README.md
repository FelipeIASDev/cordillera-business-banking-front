# Movements

The [movement model](domain/movement.ts) is framework-independent. [Query/page contracts](infrastructure/movement.contracts.ts) and the [HTTP adapter](infrastructure/movements-http.ts) preserve the official API contract. Application coordination and presentation have not been implemented; add them only with the screen behavior that needs them.
