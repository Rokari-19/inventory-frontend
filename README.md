# Yardstock Inventory Frontend

A responsive React + TypeScript application for the multi-location building-materials inventory platform.

## Stack

- React 18 and TypeScript
- Vite
- Lucide icons
- Fetch-based API client with token authentication
- Responsive desktop, tablet and mobile layouts

## Local development

Requirements: Node.js 20 or newer and npm.

```bash
git clone https://github.com/Rokari-19/inventory-frontend.git
cd inventory-frontend
npm install
cp .env.example .env
npm run dev
```

Set `VITE_API_BASE_URL` to the origin serving the Django API, without a trailing slash. The default is `http://127.0.0.1:8000`.

The Django backend must allow the Vite origin in `CORS_ALLOWED_ORIGINS` and `CSRF_TRUSTED_ORIGINS`, then be started with the configured database and migrations applied.

## Authentication and organization scope

The sign-in form posts username and password to Djoser's `/api/v1/token/login/` endpoint. The token is held in session storage and sent as:

```http
Authorization: Token <auth_token>
```

After login, the application loads `/api/v2/operations/organizations/`. The user selects an organization and branch scope. All operations requests carry `X-Organization-ID`, and the API remains responsible for enforcing membership, role, and branch permissions. The frontend hides some actions based on the returned role for usability, but this is not a security boundary.

## Implemented screens and API coverage

- Overview: product and stock metrics, low-stock watchlist, recent stock movements.
- Inventory: product catalogue, reorder levels, branch balances, one-time opening stock.
- Suppliers: directory and supplier creation.
- Catalogue: categories and units of measure.
- Purchase orders: create, approve, receive partial deliveries, cancel unreceived orders.
- Stock transfers: request, approve, reject, cancel, dispatch, receive and record delivery discrepancies.
- Sales: create drafts, complete sales, and void a completed sale with reversal movements.
- Adjustments: request a physical-count adjustment and approve or reject it.
- Locations: accessible branch list.
- Stock ledger: immutable movement history and movement-type filters.
- Activity log: organization-scoped audit events.

List requests follow DRF page-number pagination and fetch each page. Form payloads use the API's nested line format. The client generates an idempotency key for each purchase receipt and opening balance request.

## Build and typecheck

```bash
npm run typecheck
npm run build
npm run preview
```

## Notes

- Branch provisioning, organization setup, and membership management are administrator-controlled in the Django admin.
- The UI currently makes one-line purchase orders, transfers, sales, and adjustments to keep entry forms compact. The API accepts multiple lines per document.
- The application does not store passwords or persist tokens across browser sessions.
- The API is the source of truth for quantities and permissions. Never infer inventory by editing browser state.
