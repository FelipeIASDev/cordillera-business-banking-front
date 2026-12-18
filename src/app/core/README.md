# Core

Application-wide infrastructure belongs here. [HTTP account access](http/accounts-http.ts) is shared by movements and transfers; [HTTP error contracts](http/banking-api.contracts.ts) describe the banking boundary. Feature-specific adapters remain inside their feature. Domain code does not import this area.
