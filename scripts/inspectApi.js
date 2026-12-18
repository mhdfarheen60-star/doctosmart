/**
 * Safe structural inspection of the external API response.
 *
 * Prints status, content type, top-level keys and the first record's keys.
 * It never prints credentials, headers, or patient values.
 *
 * Usage: npm run inspect:api
 */
const axios = require('axios');
const env = require('../src/config/env');

(async () => {
  try {
    const response = await axios.get(env.externalApiUrl, {
      params: { user_id: 1, clinic_id: 1, page_no: 0 },
      auth: { username: env.apiUsername, password: env.apiPassword },
      headers: { Accept: 'application/json' },
      timeout: env.requestTimeoutMs,
      responseType: 'text',
      transformResponse: [(data) => data],
      validateStatus: () => true,
    });

    const contentType = String(response.headers['content-type'] || '');
    console.log('Status:', response.status);
    console.log('Content-Type:', contentType || '(none)');

    if (!contentType.toLowerCase().includes('json')) {
      console.log(
        'Non-JSON body preview:',
        String(response.data).replace(/\s+/g, ' ').slice(0, 200),
      );
      return;
    }

    const payload = JSON.parse(response.data);
    console.log('Top-level keys:', Object.keys(payload));
    console.log('result is array:', Array.isArray(payload.result), '| count:', payload.result?.length ?? 'n/a');
    if (Array.isArray(payload.result) && payload.result[0]) {
      console.log('First record keys:', Object.keys(payload.result[0]));
    }
  } catch (error) {
    console.log('Inspection failed:', error.code || error.message);
  }
})();
