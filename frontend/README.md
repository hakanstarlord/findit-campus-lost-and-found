# FindIt – Frontend

React + TypeScript + Vite + Tailwind CSS + React Router.

## Run locally

Requires Node.js 20.19 or newer (or 22.12 or newer).

```bash
cd frontend
npm install
npm run dev
```

The app runs at http://localhost:5173.

## Backend

The frontend calls the FastAPI backend at http://127.0.0.1:8000 (set in `src/api/client.ts`).
Start the backend first (see the main README). The frontend has no sample data.
If the backend cannot be reached, the lists stay empty and a red message with a
"Try again" button is shown under the menu.

## Login

Login and registration use the backend endpoints `POST /auth/register`, `POST /auth/login`
and `GET /auth/me`. After login the access token is kept in `localStorage` and sent as
`Authorization: Bearer <token>`. The backend must be running to log in.

## Scripts

- `npm run dev` – start the development server
- `npm run build` – build for production
- `npm run lint` – check the code with ESLint

## Folder structure

```text
src/
  api/         API client and types
  auth/        auth context, useAuth hook, route guard
  components/  Navbar, Layout, AuthShell, ItemCard, ItemImage, ClaimBadge, ServerError
  pages/       Login, Register, Home, Browse, ItemDetail, ReportItem, MyReports,
               ClaimRequest, MyClaims, StaffClaims, ClaimReview, QrLabel,
               Dashboard, StorageLimit, AdminSettings, Notifications
  utils/       date helpers
```