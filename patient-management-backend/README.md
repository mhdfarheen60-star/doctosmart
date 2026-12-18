# Patient Management API — Backend

A secure, production-ready REST API built with **Node.js, Express.js and
JavaScript (CommonJS)**. It sits between the React + Vite frontend and the
external DoctoSmart patient API, keeping the external Basic Auth credentials
on the server and returning a consistent JSON contract to the browser.

## Features

- `GET /api/health` health check.
- `GET /api/patients` with query validation, Basic Auth upstream request,
  response validation, field mapping and consistent pagination metadata.
- Strict JSON-only responses, even for HTML/invalid/timed-out upstream replies.
- Helmet security headers, CORS restricted to the configured frontend origin,
  rate limiting, upstream timeout, safe error messages and no credential logging.
- Automated tests (`npm test`) covering success, validation, every upstream
  error scenario, HTML responses, invalid JSON, timeouts, CORS and rate limiting.

## Technology stack

| Purpose | Package |
|---|---|
| Runtime / framework | Node.js (>= 18), Express 5 |
| External HTTP requests | Axios |
| Environment configuration | dotenv |
| CORS | cors |
| Security headers | Helmet |
| Rate limiting | express-rate-limit |
| Request logging | Morgan |
| Tests | Node.js built-in test runner (`node:test`) |

JavaScript (CommonJS) only — no TypeScript, no unnecessary dependencies.

## Project structure

```
patient-management-backend/
├── scripts/
│   └── inspectApi.js          # Safe structural check of the external API (keys only)
├── src/
│   ├── config/
│   │   └── env.js             # Loads/validates environment variables
│   ├── controllers/
│   │   └── patientController.js
│   ├── services/
│   │   └── patientService.js  # Axios call, response parsing, field mapping
│   ├── routes/
│   │   └── patientRoutes.js
│   ├── middleware/
│   │   ├── errorHandler.js
│   │   └── notFound.js
│   ├── utils/
│   │   └── responseHandler.js # AppError + success/error senders
│   └── app.js                 # Express app (security, CORS, limiter, routes)
├── tests/
│   └── backend.test.js        # Automated API tests (local stub upstream)
├── .env                       # Local secrets — NEVER commit (not in the repo)
├── .gitignore
├── package.json
├── README.md
└── server.js                  # Starts HTTP server + graceful shutdown
```

## 1. Prerequisites

- Node.js 18 or newer (developed on Node 25)
- npm

## 2. Installation

```bash
cd patient-management-backend
npm install
```

## 3. Environment configuration

Create a `.env` file in this folder (it is gitignored and is **not** part of the
repository) and fill in the password supplied in the practical test document:

```bash
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
EXTERNAL_API_URL=https://demo.lupinary.com/api/patients
API_USERNAME=doctosmarttest
API_PASSWORD=your_api_password_here
EXTERNAL_API_TIMEOUT_MS=10000
```

| Variable | Required | Default | Description |
|---|---|---|---|
| `PORT` | No | `5000` | Port the backend listens on |
| `NODE_ENV` | Yes | — | `development`, `production` or `test` |
| `CLIENT_URL` | Yes | — | Allowed browser origin (Vite dev server), e.g. `http://localhost:5173` |
| `EXTERNAL_API_URL` | Yes | — | `https://demo.lupinary.com/api/patients` |
| `API_USERNAME` | Yes | — | External API Basic Auth username (`doctosmarttest`) |
| `API_PASSWORD` | Yes | — | External API Basic Auth password (from the test document) |
| `EXTERNAL_API_TIMEOUT_MS` | No | `10000` | Upstream request timeout in milliseconds (500–120000) |

`.env` is listed in `.gitignore` and must never be committed. Credentials are
only read by the backend and are never included in responses or logs. The
request logger (Morgan) logs only method, URL, status and response time —
never headers.

## 4. Starting the backend

```bash
npm start        # production-style start
npm run dev      # auto-restart on file changes (node --watch)
```

Expected console output:

```
Patient Management API listening on http://localhost:5000 (development)
```

Server-side errors are logged as short sanitized lines; stack traces and
request headers (including `Authorization`) are never logged.

## 5. API endpoints

### Root (service info)

`GET /`

Response `200`:

```json
{
  "success": true,
  "message": "Patient Management API is running",
  "endpoints": {
    "health": "GET /api/health",
    "patients": "GET /api/patients?user_id=1&clinic_id=1&page_no=0"
  }
}
```

### A. Health check

`GET /api/health`

Response `200`:

```json
{
  "success": true,
  "message": "Patient Management API is running"
}
```

### B. Get patients

`GET /api/patients?user_id=1&clinic_id=1&page_no=0`

Query parameters (all required):

| Parameter | Type | Validation |
|---|---|---|
| `user_id` | integer | Required, positive integer (`>= 1`) |
| `clinic_id` | integer | Required, positive integer (`>= 1`) |
| `page_no` | integer | Required, non-negative integer (`>= 0`, `0` is valid) |

Behavior:

1. Validates the query parameters (`400` JSON with a clear message if missing/invalid).
2. Builds the external request to `EXTERNAL_API_URL` with `user_id`, `clinic_id`, `page_no`.
3. Attaches Basic Auth from `API_USERNAME` / `API_PASSWORD`.
4. Sends the request with Axios and a configured timeout.
5. Validates the response `Content-Type` and rejects HTML or non-JSON bodies.
6. Parses JSON and validates the response envelope.
7. Maps each patient record to the normalized frontend structure.
8. Returns consistent JSON, or a safe JSON error. It never fabricates records.

Success response `200`:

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
  "pagination": {
    "current_page": 0,
    "total_count": 8
  }
}
```

- `pagination.current_page` is the requested `page_no`.
- `pagination.total_count` is passed through when the external API provides it.
- Missing/empty fields in upstream records become `null` (the frontend renders `-`).

#### External API mapping

The external API returns a `result` array and a `total_count` counter:

```
{
  "result": [ { "registration_id": ..., "patient_name": ..., "gender": ..., "age": ..., "mobile_no": ..., "address": ..., ... } ],
  "total_count": 8,
  "message": "..."
}
```

Mapping (centralized in `src/services/patientService.js` as `PATIENT_FIELD_MAP`):

| Frontend column | API response field | External property |
|---|---|---|
| Reg. ID | `reg_id` | `registration_id` |
| Name | `name` | `patient_name` |
| Gender | `gender` | `gender` |
| Age | `age` | `age` |
| Mobile | `mobile` | `mobile_no` |
| Address | `address` | `address` |

> **Verification note:** at the time of writing, `demo.lupinary.com` is
> returning its hosting provider's **"Account Suspended"** HTML page, so the
> live JSON payload could not be re-inspected from this environment. The
> mapping is isolated in `PATIENT_FIELD_MAP` and can be checked/updated in one
> place. Run `npm run inspect:api` once the API responds with JSON — it prints
> only the status, content type, top-level keys and first record keys (never
> credentials or patient values). If the record keys differ, update
> `PATIENT_FIELD_MAP`. As a safety net, if records contain none of the mapped
> fields the backend returns a `502` mapping error instead of blank rows.

## 6. Error responses

All errors use the same JSON shape:

```json
{
  "success": false,
  "message": "Short description",
  "error": "Safe detail"
}
```

No stack traces, internal messages, credentials or request headers are exposed.

| Situation | HTTP status | `message` | `error` example |
|---|---|---|---|
| Missing query parameter(s) | `400` | `Missing required query parameter` | `Missing required query parameter(s): user_id` |
| Invalid `user_id` / `clinic_id` | `400` | `Invalid query parameter` | `Query parameter 'user_id' must be a positive integer` |
| Invalid `page_no` | `400` | `Invalid page number` | `Query parameter 'page_no' must be a non-negative integer` |
| Malformed JSON request body | `400` | `Invalid JSON in request body` | `The request body contains malformed JSON` |
| Unknown route | `404` | `Route not found` | `Cannot GET /api/unknown` |
| Rate limit exceeded | `429` | `Too many requests` | `Rate limit exceeded. Please try again later.` |
| External 401 (invalid credentials) | `502` | `External API authentication failed` | `...rejected the server credentials (upstream 401)` |
| External 403 | `502` | `External API access forbidden` | `...denied access (upstream 403)` |
| External 404 | `404` | `External API endpoint not found` | `...endpoint was not found (upstream 404)` |
| External 429 | `429` | `External API rate limit exceeded` | `...please try again later (upstream 429)` |
| External 5xx / 500 | `502` | `External API server error` | `The external patient service responded with status 500` |
| External 4xx (other) | `502` | `External API rejected the request` | `The external patient service responded with status 400` |
| HTML instead of JSON | `502` | `External API returned an unexpected response format` | `Expected JSON but received HTML` |
| Non-JSON content type | `502` | `External API returned an unexpected response format` | `Expected JSON but received text/plain` |
| Invalid JSON body | `502` | `External API returned invalid JSON` | `Response body could not be parsed as JSON` |
| Unexpected JSON structure / unmappable records | `502` | `External API returned an unexpected response structure` | `Expected a 'result' array in the external API response` |
| Request timeout | `504` | `External API request timed out` | `The external patient service did not respond in time` |
| Network failure / server unavailable | `503` | `External API is unavailable` | `Could not connect to the external patient service` |
| Unknown server error | `500` | `Internal server error` | `An unexpected error occurred` |

> Test case 8 — when the upstream returns HTTP 200 with HTML (as the suspended
> demo host does), the backend returns `502` with exactly:
> `{ "success": false, "message": "External API returned an unexpected response format", "error": "Expected JSON but received HTML" }`.

## 7. Security

- Credentials only in `.env` (gitignored), never hardcoded in source, never sent to the frontend.
- Axios request config (which contains `auth`) is never logged or returned.
- Helmet security headers; `x-powered-by` disabled.
- CORS restricted to `CLIENT_URL` with only `GET` and `Accept`/`Content-Type` headers.
- Rate limit: 100 requests per 15 minutes per IP on `/api/*` (JSON `429` response).
- Query validation before any upstream call.
- Upstream timeout (`EXTERNAL_API_TIMEOUT_MS`).
- Safe error handler strips stack traces and internal details; upstream 500 bodies are not echoed.

## 8. Testing

### Automated tests

```bash
npm test
```

The suite starts the real Express app against a **local stub upstream** (used
only inside `tests/`) and verifies 20 cases: root info, health, valid mapping and
pagination, Basic Auth/query forwarding, missing/invalid parameters, upstream
401/403/404/429/500, HTML 200, redirect-to-HTML, invalid JSON, non-JSON content
type, timeout, network failure, unexpected structure, unmappable records, empty
result, unknown routes, malformed request body, CORS preflight and rate limit.
Production code never uses stub data; it always calls `EXTERNAL_API_URL`.

### Postman testing

Start the server (`npm start`), then create a Postman collection with base URL
`http://localhost:5000`:

| # | Request | Expected result |
|---|---|---|
| 1 | `GET /api/health` | `200`, `{ "success": true, "message": "Patient Management API is running" }` |
| 2 | `GET /api/patients?user_id=1&clinic_id=1&page_no=0` | `200` with mapped `data` + `pagination` when upstream is healthy; currently `502` HTML-format error because the demo host is suspended |
| 3 | `GET /api/patients?clinic_id=1&page_no=0` (no `user_id`) | `400` `Missing required query parameter`, error mentions `user_id` |
| 4 | `GET /api/patients?user_id=1&page_no=0` (no `clinic_id`) | `400` `Missing required query parameter`, error mentions `clinic_id` |
| 5 | `GET /api/patients?user_id=1&clinic_id=1&page_no=abc` (or `-1`, `1.5`) | `400` `Invalid page number` |
| 6 | Set a wrong `API_PASSWORD` in `.env`, restart, call #2 | `502` `External API authentication failed` (upstream 401) when upstream is healthy |
| 7 | Set `EXTERNAL_API_URL` to an unreachable host, restart, call #2 | `503` `External API is unavailable` |
| 8 | Upstream returning HTML (current demo host does this) | `502` `External API returned an unexpected response format` / `Expected JSON but received HTML` |
| 9 | Upstream returning malformed JSON | `502` `External API returned invalid JSON` |
| 10 | Upstream slower than `EXTERNAL_API_TIMEOUT_MS` | `504` `External API request timed out` |

Postman tip: add a test script `pm.test("JSON", () => pm.response.json());` —
every backend response (success or error) is valid JSON. Scenarios 6–10 that
depend on a healthy or faulty upstream are covered deterministically by
`npm test` using the stub upstream; the current suspended host demonstrates #8
against the real upstream.

To inspect the real upstream structure safely:

```bash
npm run inspect:api
```

## 9. Frontend integration

The React + Vite frontend in the parent folder calls only this backend:

```http
GET http://localhost:5000/api/patients?user_id=1&clinic_id=1&page_no=0
```

Configuration in the frontend (`.env.local`):

```bash
VITE_API_BASE_URL=http://localhost:5000
```

Steps:

1. Start this backend on port `5000` (`npm start`).
2. Set `CLIENT_URL=http://localhost:5173` in `.env` (already the default).
3. Start the frontend (`cd .. && npm run dev`) and open `http://localhost:5173`.
4. The browser sends `Origin: http://localhost:5173`; CORS responds with
   `Access-Control-Allow-Origin: http://localhost:5173`.
5. The frontend never receives or stores the external API credentials.

## 10. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `502 ... Expected JSON but received HTML` | The external host (`demo.lupinary.com`) is returning its hosting provider's "Account Suspended" page. Nothing to fix in this backend; the provider must reactivate the account or supply a working URL in `.env` (`EXTERNAL_API_URL`). |
| `Invalid environment configuration: missing required variable ...` | `.env` is missing a required value. Create `patient-management-backend/.env` with the variables listed in §3. |
| `EADDRINUSE: address already in use ::5000` | Another process is using port 5000. Stop it or change `PORT` in `.env`. |
| Browser shows CORS error | Ensure the frontend URL matches `CLIENT_URL` in `.env` (scheme + host + port) and restart the backend after changing it. |
| `429 Too many requests` | Rate limit (100 requests / 15 min per IP). Wait for the window to reset or restart the server during development. |
| `504 External API request timed out` | Upstream is slow/unreachable; increase `EXTERNAL_API_TIMEOUT_MS` if appropriate. |
| `502 External API authentication failed` | `API_USERNAME`/`API_PASSWORD` in `.env` are wrong. Fix `.env` and restart. |
| `502 ... Patient records did not contain the expected fields` | The upstream record keys changed. Run `npm run inspect:api` and update `PATIENT_FIELD_MAP` in `src/services/patientService.js`. |
| Frontend cannot reach the backend | Confirm backend is running on port 5000 and `VITE_API_BASE_URL` points to it. |
