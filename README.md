# DoctoSmart — Patient List (Frontend + Backend)

A full-stack solution for the DoctoSmart React practical test:

- **Frontend** — React 19 + Vite app that displays patients in a clean, searchable table.
- **Backend** — secure Express 5 REST API that proxies the external patient API with Basic Auth, so credentials never reach the browser.

## Repository layout

```
.
├── src/                          # React frontend
│   ├── api/patients.js           # Calls the local backend only
│   ├── components/PatientTable.jsx
│   ├── App.jsx
│   ├── App.css
│   └── ...
├── patient-management-backend/   # Express backend (see its README)
│   ├── src/
│   │   ├── config/env.js
│   │   ├── controllers/patientController.js
│   │   ├── services/patientService.js
│   │   ├── routes/patientRoutes.js
│   │   ├── middleware/{errorHandler.js,notFound.js}
│   │   ├── utils/responseHandler.js
│   │   └── app.js
│   ├── tests/backend.test.js
│   ├── scripts/inspectApi.js
│   ├── server.js
│   └── README.md                 # Full backend documentation
├── index.html
├── package.json
└── vite.config.js
```

## Quick start

### 1. Backend (http://localhost:5000)

```bash
cd patient-management-backend
npm install
npm start
```

Before starting, create `patient-management-backend/.env` (it is gitignored) with:

```bash
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
EXTERNAL_API_URL=https://demo.lupinary.com/api/patients
API_USERNAME=doctosmarttest
API_PASSWORD=your_api_password_here
EXTERNAL_API_TIMEOUT_MS=10000
```

Environment variables are documented in [`patient-management-backend/README.md`](patient-management-backend/README.md). `.env` is gitignored and is the **only** place the external API credentials live. No `.env` file is committed to this repository.

### 2. Frontend (http://localhost:5173)

```bash
npm install
npm run dev
```

Optionally create `.env.local` (gitignored) to point at a different backend:

```bash
VITE_API_BASE_URL=http://localhost:5000
```

## API

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/` | Service info and available endpoints |
| `GET` | `/api/health` | Health check |
| `GET` | `/api/patients?user_id=1&clinic_id=1&page_no=0` | Fetch patients from the external API |

The frontend calls only the local backend. The backend validates the query, adds Basic Auth to the external request, validates that the upstream response is JSON (rejecting HTML with a `502`), and returns mapped patient records:

```json
{
  "success": true,
  "message": "Patients fetched successfully",
  "data": [
    {
      "reg_id": "REG-1001",
      "name": "Aarav Sharma",
      "gender": "Male",
      "age": 34,
      "mobile": "+91 98765 43210",
      "address": "12 MG Road, Bengaluru"
    }
  ],
  "pagination": { "current_page": 0, "total_count": 8 }
}
```

All errors use `{ "success": false, "message": "...", "error": "..." }` with an appropriate status code.

## Tests

Backend:

```bash
cd patient-management-backend
npm test        # 20 passing tests against a local stub upstream
```

Frontend:

```bash
npm run lint
npm run build
```

## Current external API status

`https://demo.lupinary.com` is currently returning its hosting provider's **"Account Suspended"** HTML page. The backend therefore returns:

```json
{
  "success": false,
  "message": "External API returned an unexpected response format",
  "error": "Expected JSON but received HTML"
}
```

with HTTP `502` — the required behaviour when the upstream does not return JSON. No patient records are fabricated. Once the provider restores the API (or `EXTERNAL_API_URL` is pointed at a working endpoint), the table loads automatically. Until then, the frontend's **Show sample data** button previews the UI with bundled sample patients.
