const path = require('path');
const dotenv = require('dotenv');

// Always load the backend's own .env regardless of the process working directory.
dotenv.config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

function fail(message) {
  throw new Error(`Invalid environment configuration: ${message}`);
}

function readRequired(name) {
  const value = process.env[name];
  if (typeof value !== 'string' || value.trim() === '') {
    fail(`missing required variable ${name}`);
  }
  return value.trim();
}

function readInteger(name, fallback, { min, max }) {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  if (!/^\d+$/.test(raw.trim())) fail(`${name} must be an integer`);
  const value = Number.parseInt(raw.trim(), 10);
  if (value < min || value > max) fail(`${name} must be between ${min} and ${max}`);
  return value;
}

const port = readInteger('PORT', 5000, { min: 1, max: 65535 });
const nodeEnv = readRequired('NODE_ENV');
const clientUrl = readRequired('CLIENT_URL').replace(/\/+$/, '');
const externalApiUrl = readRequired('EXTERNAL_API_URL');

try {
  const parsed = new URL(externalApiUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    fail('EXTERNAL_API_URL must use http or https');
  }
} catch (error) {
  if (error.message.startsWith('Invalid environment configuration')) throw error;
  fail('EXTERNAL_API_URL must be a valid URL');
}

try {
  new URL(clientUrl);
} catch {
  fail('CLIENT_URL must be a valid URL');
}

const config = Object.freeze({
  port,
  nodeEnv,
  clientUrl,
  externalApiUrl,
  apiUsername: readRequired('API_USERNAME'),
  apiPassword: readRequired('API_PASSWORD'),
  requestTimeoutMs: readInteger('EXTERNAL_API_TIMEOUT_MS', 10000, { min: 500, max: 120000 }),
});

module.exports = config;
