# FindIt – Frontend

React + TypeScript + Vite + Tailwind CSS + React Router.

## Run locally

Requires Node.js 18 or newer.

```bash
cd frontend
npm install
npm run dev
```

The app runs at http://localhost:5173.

## Backend

The frontend calls the FastAPI backend at http://127.0.0.1:8000 (set in `src/api/client.ts`).
Start the backend first (see the main README). If the backend is not running,
the category and location lists fall back to sample data.

## Login (temporary)

Login is mocked until the backend auth endpoints are ready.
Any email and password works:

- emails starting with `officer` → officer
- emails starting with `admin` → administrator
- anything else → student

## Scripts

- `npm run dev` – start the development server
- `npm run build` – build for production
- `npm run lint` – check the code with ESLint

## Folder structure

```text
src/
  api/         API client and types
  auth/        auth context, useAuth hook, route guard
  components/  Navbar, Layout, AuthShell
  pages/       Login, Register, ReportLost
```