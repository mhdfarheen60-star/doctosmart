const axios = require('axios');
const env = require('../config/env');
const { AppError } = require('../utils/responseHandler');

/**
 * Maps external API record properties to the normalized frontend structure.
 *
 * The external API is expected to return records shaped like:
 *   {
 *     registration_id, patient_name, gender, age, mobile_no, address, ...
 *   }
 * inside a top-level `result` array:
 *   { result: [...], total_count: <number>, message: <string> }
 *
 * Keeping the mapping in one place means a change to the upstream contract
 * only requires editing this table. Run `npm run inspect:api` against the
 * live API to confirm its record keys.
 */
const PATIENT_FIELD_MAP = Object.freeze({
  reg_id: 'registration_id',
  name: 'patient_name',
  gender: 'gender',
  age: 'age',
  mobile: 'mobile_no',
  address: 'address',
});

const TIMEOUT_CODES = new Set(['ECONNABORTED', 'ETIMEDOUT']);
const NETWORK_CODES = new Set([
  'ENOTFOUND',
  'ECONNREFUSED',
  'ECONNRESET',
  'EAI_AGAIN',
  'EPIPE',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ERR_NETWORK',
]);

function toNullableString(value) {
  if (value === undefined || value === null) return null;
  if (typeof value === 'object') return null;
  const text = String(value).trim();
  return text === '' ? null : text;
}

function toNullableAge(value) {
  if (value === undefined || value === null || value === '') return null;
  const age = Number(value);
  return Number.isFinite(age) && age >= 0 ? Math.trunc(age) : null;
}

function mapPatient(record) {
  const source = record && typeof record === 'object' ? record : {};
  return {
    reg_id: toNullableString(source[PATIENT_FIELD_MAP.reg_id]),
    name: toNullableString(source[PATIENT_FIELD_MAP.name]),
    gender: toNullableString(source[PATIENT_FIELD_MAP.gender]),
    age: toNullableAge(source[PATIENT_FIELD_MAP.age]),
    mobile: toNullableString(source[PATIENT_FIELD_MAP.mobile]),
    address: toNullableString(source[PATIENT_FIELD_MAP.address]),
  };
}

function translateUpstreamError(error) {
  if (error.response) {
    const status = error.response.status;

    if (status === 401) {
      return new AppError(502, 'External API authentication failed', {
        error: 'The external patient service rejected the server credentials (upstream 401)',
      });
    }
    if (status === 403) {
      return new AppError(502, 'External API access forbidden', {
        error: 'The external patient service denied access (upstream 403)',
      });
    }
    if (status === 404) {
      return new AppError(404, 'External API endpoint not found', {
        error: 'The external patient service endpoint was not found (upstream 404)',
      });
    }
    if (status === 429) {
      return new AppError(429, 'External API rate limit exceeded', {
        error: 'Too many requests were sent to the external patient service; please try again later (upstream 429)',
      });
    }
    if (status >= 500) {
      return new AppError(502, 'External API server error', {
        error: `The external patient service responded with status ${status}`,
      });
    }
    return new AppError(502, 'External API rejected the request', {
      error: `The external patient service responded with status ${status}`,
    });
  }

  if (TIMEOUT_CODES.has(error.code) || /timeout/i.test(error.message || '')) {
    return new AppError(504, 'External API request timed out', {
      error: 'The external patient service did not respond in time',
    });
  }

  if (NETWORK_CODES.has(error.code)) {
    return new AppError(503, 'External API is unavailable', {
      error: 'Could not connect to the external patient service',
    });
  }

  return new AppError(502, 'External API request failed', {
    error: 'The request to the external patient service failed',
  });
}

function looksLikeHtml(contentType, body) {
  return (
    contentType.includes('text/html') ||
    contentType.includes('application/xhtml') ||
    /^\s*<(!doctype\s+html|html[\s>])/i.test(body || '')
  );
}

function parseUpstreamBody(response) {
  const contentType = String(response.headers?.['content-type'] || '').toLowerCase();
  const body = typeof response.data === 'string' ? response.data : '';

  if (looksLikeHtml(contentType, body)) {
    throw new AppError(502, 'External API returned an unexpected response format', {
      error: 'Expected JSON but received HTML',
    });
  }

  const isJsonContentType =
    contentType.includes('application/json') || contentType.includes('+json');

  if (!isJsonContentType) {
    throw new AppError(502, 'External API returned an unexpected response format', {
      error: `Expected JSON but received ${contentType || 'an unknown content type'}`,
    });
  }

  if (body.trim() === '') {
    throw new AppError(502, 'External API returned invalid JSON', {
      error: 'The response body was empty',
    });
  }

  try {
    return JSON.parse(body);
  } catch {
    throw new AppError(502, 'External API returned invalid JSON', {
      error: 'Response body could not be parsed as JSON',
    });
  }
}

async function fetchPatients({ userId, clinicId, pageNo }) {
  let response;

  try {
    response = await axios.get(env.externalApiUrl, {
      params: {
        user_id: userId,
        clinic_id: clinicId,
        page_no: pageNo,
      },
      auth: {
        username: env.apiUsername,
        password: env.apiPassword,
      },
      headers: { Accept: 'application/json' },
      timeout: env.requestTimeoutMs,
      responseType: 'text',
      // Keep the raw body so content type and JSON validity can be checked explicitly.
      transformResponse: [(data) => data],
    });
  } catch (error) {
    throw translateUpstreamError(error);
  }

  const payload = parseUpstreamBody(response);

  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.result)) {
    throw new AppError(502, 'External API returned an unexpected response structure', {
      error: "Expected a 'result' array in the external API response",
    });
  }

  const patients = payload.result.map(mapPatient);

  // Guard against a silent mapping mismatch if the upstream record shape changes.
  if (
    patients.length > 0 &&
    patients.every((patient) => Object.values(patient).every((value) => value === null))
  ) {
    console.error(
      `[patientService] Patient records could not be mapped. Upstream record keys: ${Object.keys(
        payload.result[0] || {},
      ).join(', ')}`,
    );
    throw new AppError(502, 'External API returned an unexpected response structure', {
      error: 'Patient records did not contain the expected fields',
    });
  }

  const pagination = { current_page: pageNo };
  const totalCount = Number(payload.total_count);
  if (Number.isFinite(totalCount)) {
    pagination.total_count = totalCount;
  }

  return { patients, pagination };
}

module.exports = { fetchPatients, mapPatient, PATIENT_FIELD_MAP };
