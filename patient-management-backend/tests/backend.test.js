const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const UPSTREAM_USER = 'test-user';
const UPSTREAM_PASS = 'test-pass';
const CLIENT_ORIGIN = 'http://localhost:5173';

const successPayload = {
  result: [
    {
      id: 101,
      registration_id: 'REG-1001',
      patient_name: 'Test Patient',
      gender: 'Male',
      age: 34,
      mobile_no: '+91 98765 43210',
      address: '12 Test Street',
      email: 'hidden@example.com',
    },
    {
      id: 102,
      registration_id: '',
      patient_name: 'Second Person',
      gender: null,
      age: '28',
      mobile_no: null,
      address: '   ',
    },
  ],
  total_count: 2,
  message: 'Patients retrieved',
};

let stubServer;
let backendServer;
let baseUrl;
let lastUpstreamRequest = null;

const jsonResponse = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
};

before(async () => {
  stubServer = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    lastUpstreamRequest = {
      method: req.method,
      pathname: url.pathname,
      query: Object.fromEntries(url.searchParams),
      authorization: req.headers.authorization || null,
      accept: req.headers.accept || null,
    };

    if (url.pathname === '/suspended') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end('<html><head><title>Account Suspended</title></head><body>This Account has been suspended.</body></html>');
      return;
    }

    if (url.pathname !== '/api/patients') {
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ message: 'Not found' }));
      return;
    }

    const clinicId = Number(url.searchParams.get('clinic_id'));

    switch (clinicId) {
      case 1:
        jsonResponse(res, 200, successPayload);
        return;
      case 2:
        jsonResponse(res, 401, { message: 'Unauthorized' });
        return;
      case 3:
        jsonResponse(res, 403, { message: 'Forbidden' });
        return;
      case 4:
        jsonResponse(res, 404, { message: 'Not found' });
        return;
      case 5:
        jsonResponse(res, 429, { message: 'Too many requests' });
        return;
      case 6:
        jsonResponse(res, 500, { message: 'Upstream exploded: internal details' });
        return;
      case 7:
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end('<!DOCTYPE html><html><head><title>Account Suspended</title></head><body>suspended</body></html>');
        return;
      case 8:
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
        res.end('{"result": [');
        return;
      case 9: {
        const timer = setTimeout(() => {
          if (!res.writableEnded) jsonResponse(res, 200, successPayload);
        }, 1200);
        req.on('close', () => clearTimeout(timer));
        return;
      }
      case 10:
        req.socket.destroy();
        return;
      case 11:
        res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
        res.end(JSON.stringify(successPayload));
        return;
      case 12:
        jsonResponse(res, 200, { message: 'No result here', data: [] });
        return;
      case 13:
        jsonResponse(res, 200, {
          result: [{ unknown_a: 'x', unknown_b: 'y' }],
          total_count: 1,
        });
        return;
      case 14:
        jsonResponse(res, 200, { result: [], total_count: 0 });
        return;
      case 15:
        res.writeHead(302, { location: '/suspended' });
        res.end();
        return;
      default:
        jsonResponse(res, 200, successPayload);
    }
  });

  await new Promise((resolve) => stubServer.listen(0, '127.0.0.1', resolve));
  const stubPort = stubServer.address().port;

  // Configure the backend before it is required (dotenv does not override existing env vars).
  process.env.NODE_ENV = 'test';
  process.env.PORT = '5000';
  process.env.CLIENT_URL = CLIENT_ORIGIN;
  process.env.EXTERNAL_API_URL = `http://127.0.0.1:${stubPort}/api/patients`;
  process.env.API_USERNAME = UPSTREAM_USER;
  process.env.API_PASSWORD = UPSTREAM_PASS;
  process.env.EXTERNAL_API_TIMEOUT_MS = '500';

  const app = require('../src/app');
  backendServer = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => backendServer.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${backendServer.address().port}`;
});

after(async () => {
  if (backendServer) {
    const backendClosed = new Promise((resolve) => backendServer.close(resolve));
    backendServer.closeAllConnections?.();
    await backendClosed;
  }

  if (stubServer) {
    const stubClosed = new Promise((resolve) => stubServer.close(resolve));
    stubServer.closeAllConnections?.();
    await stubClosed;
  }
});

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, options);
  const text = await response.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    // Leave body as null; tests assert JSON parseability where needed.
  }
  return { status: response.status, headers: response.headers, text, body };
}

const patientsUrl = (clinicId, pageNo = 0, userId = 1) =>
  `/api/patients?user_id=${userId}&clinic_id=${clinicId}&page_no=${pageNo}`;

test('GET / returns API information JSON', async () => {
  const res = await request('/');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, {
    success: true,
    message: 'Patient Management API is running',
    endpoints: {
      health: 'GET /api/health',
      patients: 'GET /api/patients?user_id=1&clinic_id=1&page_no=0',
    },
  });
});

test('GET /api/health returns the exact expected JSON', async () => {
  const res = await request('/api/health');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /application\/json/);
  assert.deepEqual(res.body, {
    success: true,
    message: 'Patient Management API is running',
  });
  assert.equal(res.headers.get('x-powered-by'), null);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
});

test('GET /api/patients returns mapped patients and forwarding metadata', async () => {
  const res = await request(patientsUrl(1), { headers: { Origin: CLIENT_ORIGIN } });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), CLIENT_ORIGIN);
  assert.deepEqual(res.body, {
    success: true,
    message: 'Patients fetched successfully',
    data: [
      {
        reg_id: 'REG-1001',
        name: 'Test Patient',
        gender: 'Male',
        age: 34,
        mobile: '+91 98765 43210',
        address: '12 Test Street',
      },
      {
        reg_id: null,
        name: 'Second Person',
        gender: null,
        age: 28,
        mobile: null,
        address: null,
      },
    ],
    pagination: { current_page: 0, total_count: 2 },
  });

  // Upstream received correct Basic Auth and query parameters.
  assert.equal(
    lastUpstreamRequest.authorization,
    'Basic ' + Buffer.from(`${UPSTREAM_USER}:${UPSTREAM_PASS}`).toString('base64'),
  );
  assert.deepEqual(lastUpstreamRequest.query, { user_id: '1', clinic_id: '1', page_no: '0' });
  assert.equal(lastUpstreamRequest.method, 'GET');
  assert.equal(lastUpstreamRequest.accept, 'application/json');
});

test('GET /api/patients reflects a different valid page_no', async () => {
  const res = await request(patientsUrl(1, 3, 2));
  assert.equal(res.status, 200);
  assert.equal(res.body.pagination.current_page, 3);
  assert.deepEqual(lastUpstreamRequest.query, { user_id: '2', clinic_id: '1', page_no: '3' });
});

test('missing query parameters return 400 JSON', async () => {
  const cases = [
    ['/api/patients?clinic_id=1&page_no=0', 'user_id'],
    ['/api/patients?user_id=1&page_no=0', 'clinic_id'],
    ['/api/patients?user_id=1&clinic_id=1', 'page_no'],
    ['/api/patients', 'user_id'],
  ];

  for (const [path, field] of cases) {
    const res = await request(path);
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.equal(res.body.message, 'Missing required query parameter');
    assert.match(res.body.error, new RegExp(field));
  }
});

test('invalid query values return 400 JSON', async () => {
  const pageCases = ['abc', '-1', '1.5', '0x1', '0&page_no=1'];
  for (const pageNo of pageCases) {
    const res = await request(`/api/patients?user_id=1&clinic_id=1&page_no=${pageNo}`);
    assert.equal(res.status, 400, `page_no=${pageNo}`);
    assert.equal(res.body.success, false);
    assert.equal(res.body.message, 'Invalid page number');
  }

  const userCases = ['0', '-5', 'abc', '1.2'];
  for (const userId of userCases) {
    const res = await request(`/api/patients?user_id=${userId}&clinic_id=1&page_no=0`);
    assert.equal(res.status, 400, `user_id=${userId}`);
    assert.equal(res.body.success, false);
    assert.equal(res.body.message, 'Invalid query parameter');
  }
});

test('upstream 401 is reported as a safe authentication failure', async () => {
  const res = await request(patientsUrl(2));
  assert.equal(res.status, 502);
  assert.equal(res.body.success, false);
  assert.equal(res.body.message, 'External API authentication failed');
  assert.match(res.body.error, /401/);
  assert.doesNotMatch(res.text, new RegExp(UPSTREAM_PASS.replace(/\$/g, '\\$')));
  assert.doesNotMatch(res.text, /test-pass|test-user/);
});

test('upstream 403, 404, 429 and 500 are translated to safe JSON errors', async () => {
  const cases = [
    [3, 502, 'External API access forbidden'],
    [4, 404, 'External API endpoint not found'],
    [5, 429, 'External API rate limit exceeded'],
    [6, 502, 'External API server error'],
  ];

  for (const [clinicId, status, message] of cases) {
    const res = await request(patientsUrl(clinicId));
    assert.equal(res.status, status, `clinic ${clinicId}`);
    assert.equal(res.body.success, false);
    assert.equal(res.body.message, message);
    assert.equal(typeof res.body.error, 'string');
    assert.doesNotMatch(res.text, /Upstream exploded/);
    assert.doesNotMatch(res.text, /stack|at Object|node_modules/i);
  }
});

test('HTML response with HTTP 200 returns the required error payload', async () => {
  const res = await request(patientsUrl(7));
  assert.equal(res.status, 502);
  assert.deepEqual(res.body, {
    success: false,
    message: 'External API returned an unexpected response format',
    error: 'Expected JSON but received HTML',
  });
  assert.match(res.headers.get('content-type'), /application\/json/);
});

test('redirect to an HTML page is detected as HTML, not followed as success', async () => {
  const res = await request(patientsUrl(15));
  assert.equal(res.status, 502);
  assert.deepEqual(res.body, {
    success: false,
    message: 'External API returned an unexpected response format',
    error: 'Expected JSON but received HTML',
  });
});

test('invalid JSON returns a safe JSON error', async () => {
  const res = await request(patientsUrl(8));
  assert.equal(res.status, 502);
  assert.equal(res.body.success, false);
  assert.equal(res.body.message, 'External API returned invalid JSON');
  assert.equal(res.body.error, 'Response body could not be parsed as JSON');
});

test('non-JSON content type is rejected', async () => {
  const res = await request(patientsUrl(11));
  assert.equal(res.status, 502);
  assert.equal(res.body.success, false);
  assert.equal(res.body.message, 'External API returned an unexpected response format');
  assert.match(res.body.error, /Expected JSON but received text\/plain/);
});

test('request timeout returns 504 JSON', async () => {
  const res = await request(patientsUrl(9));
  assert.equal(res.status, 504);
  assert.equal(res.body.success, false);
  assert.equal(res.body.message, 'External API request timed out');
});

test('network connection failure returns 503 JSON', async () => {
  const res = await request(patientsUrl(10));
  assert.equal(res.status, 503);
  assert.equal(res.body.success, false);
  assert.equal(res.body.message, 'External API is unavailable');
});

test('unexpected response structure returns 502 JSON', async () => {
  const res = await request(patientsUrl(12));
  assert.equal(res.status, 502);
  assert.equal(res.body.success, false);
  assert.equal(res.body.message, 'External API returned an unexpected response structure');
  assert.match(res.body.error, /result/);
});

test('unmappable patient records return 502 instead of blank rows', async () => {
  const res = await request(patientsUrl(13));
  assert.equal(res.status, 502);
  assert.equal(res.body.success, false);
  assert.equal(res.body.message, 'External API returned an unexpected response structure');
  assert.equal(res.body.error, 'Patient records did not contain the expected fields');
});

test('empty patient result is a valid success response', async () => {
  const res = await request(patientsUrl(14));
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, {
    success: true,
    message: 'Patients fetched successfully',
    data: [],
    pagination: { current_page: 0, total_count: 0 },
  });
});

test('unknown routes and malformed request bodies return JSON errors', async () => {
  const notFound = await request('/api/does-not-exist');
  assert.equal(notFound.status, 404);
  assert.equal(notFound.body.success, false);
  assert.equal(notFound.body.message, 'Route not found');

  const badBody = await request('/api/health', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{bad json',
  });
  assert.equal(badBody.status, 400);
  assert.equal(badBody.body.success, false);
  assert.equal(badBody.body.message, 'Invalid JSON in request body');
});

test('CORS preflight allows only the configured frontend origin', async () => {
  const allowed = await request('/api/patients?user_id=1&clinic_id=1&page_no=0', {
    method: 'OPTIONS',
    headers: {
      Origin: CLIENT_ORIGIN,
      'Access-Control-Request-Method': 'GET',
    },
  });
  assert.equal(allowed.headers.get('access-control-allow-origin'), CLIENT_ORIGIN);
  assert.match(allowed.headers.get('access-control-allow-methods') || '', /GET/);

  const disallowed = await request('/api/health', {
    headers: { Origin: 'http://evil.example' },
  });
  assert.notEqual(disallowed.headers.get('access-control-allow-origin'), 'http://evil.example');
});

test('rate limiting returns JSON 429 after the configured limit', async () => {
  let limited = null;
  for (let i = 0; i < 105; i += 1) {
    const res = await request('/api/health');
    if (res.status === 429) {
      limited = res;
      break;
    }
  }
  assert.ok(limited, 'expected a 429 response within 105 requests');
  assert.equal(limited.body.success, false);
  assert.equal(limited.body.message, 'Too many requests');
  assert.equal(typeof limited.body.error, 'string');
});
