const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/+$/, '')
const API_PATH = '/api/patients'
const USER_ID = 1
const CLINIC_ID = 1
const PAGE_NO = 0
const REQUEST_TIMEOUT_MS = 20000

export class ApiError extends Error {
  constructor(message, { status, kind } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.kind = kind
  }
}

/**
 * Normalises a key so lookups work across snake_case, camelCase and
 * spaced field names returned by different API versions.
 */
function normalizeKey(key) {
  return String(key).toLowerCase().replace(/[^a-z0-9]/g, '')
}

function pick(source, aliases) {
  if (!source || typeof source !== 'object') return undefined
  const map = new Map(
    Object.entries(source).map(([key, value]) => [normalizeKey(key), value]),
  )
  for (const alias of aliases) {
    const value = map.get(normalizeKey(alias))
    if (value !== undefined && value !== null && value !== '') return value
  }
  return undefined
}

function asText(value) {
  if (value === undefined || value === null) return ''
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number') return String(value)
  if (typeof value === 'object') {
    // Some APIs return { id, name } style objects for relations.
    return asText(value.name ?? value.title ?? value.label ?? value.value)
  }
  return String(value)
}

function calculateAge(dob) {
  if (!dob) return undefined
  const birth = new Date(dob)
  if (Number.isNaN(birth.getTime())) return undefined
  const today = new Date()
  let age = today.getFullYear() - birth.getFullYear()
  const monthDiff = today.getMonth() - birth.getMonth()
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age -= 1
  }
  return age >= 0 && age < 150 ? age : undefined
}

function normalizePatient(raw, index) {
  const source =
    raw && typeof raw === 'object' && raw.patient && typeof raw.patient === 'object'
      ? { ...raw, ...raw.patient }
      : raw

  const firstName = asText(pick(source, ['first_name', 'firstname', 'first']))
  const lastName = asText(pick(source, ['last_name', 'lastname', 'last']))
  const joinedName = [firstName, lastName].filter(Boolean).join(' ')

  const name =
    asText(
      pick(source, [
        'name',
        'patient_name',
        'patientname',
        'full_name',
        'fullname',
        'display_name',
      ]),
    ) || joinedName

  const ageValue = pick(source, ['age', 'patient_age'])
  const parsedAge =
    ageValue === undefined || ageValue === '' ? NaN : Number.parseInt(ageValue, 10)

  const dob = pick(source, [
    'dob',
    'date_of_birth',
    'dateofbirth',
    'birth_date',
    'birthdate',
  ])

  const regId = asText(
    pick(source, [
      'reg_id',
      'regid',
      'reg_no',
      'regno',
      'registration_id',
      'registration_no',
      'patient_id',
      'patientid',
      'patient_code',
      'mrn',
      'id',
    ]),
  )

  return {
    id: regId || `row-${index}`,
    regId,
    name,
    gender: asText(pick(source, ['gender', 'sex'])),
    age: Number.isFinite(parsedAge) ? parsedAge : calculateAge(dob),
    mobile: asText(
      pick(source, [
        'mobile',
        'mobile_no',
        'mobileno',
        'mobile_number',
        'phone',
        'phone_no',
        'phoneno',
        'phone_number',
        'contact',
        'contact_no',
        'contactno',
        'contact_number',
      ]),
    ),
    address: asText(
      pick(source, [
        'address',
        'full_address',
        'fulladdress',
        'patient_address',
        'addr',
        'location',
      ]),
    ),
  }
}

function findPatientList(payload) {
  if (Array.isArray(payload)) return payload
  if (!payload || typeof payload !== 'object') return null

  const directKeys = ['patients', 'results', 'records', 'items', 'rows', 'list']
  for (const key of directKeys) {
    const value = payload[key]
    if (Array.isArray(value)) return value
  }

  if (payload.data !== undefined) {
    if (Array.isArray(payload.data)) return payload.data
    if (payload.data && typeof payload.data === 'object') {
      for (const key of directKeys) {
        if (Array.isArray(payload.data[key])) return payload.data[key]
      }
      // Handle { data: { data: [...] } }
      if (Array.isArray(payload.data.data)) return payload.data.data
    }
  }

  return null
}

function buildUrl() {
  const params = new URLSearchParams({
    user_id: String(USER_ID),
    clinic_id: String(CLINIC_ID),
    page_no: String(PAGE_NO),
  })
  return `${API_BASE_URL}${API_PATH}?${params.toString()}`
}

async function readJson(response) {
  const text = await response.text()

  if (!text.trim()) {
    throw new ApiError('The server returned an empty response.', {
      status: response.status,
      kind: 'empty',
    })
  }

  try {
    return JSON.parse(text)
  } catch {
    const contentType = response.headers.get('content-type') || ''
    const looksLikeHtml =
      contentType.includes('text/html') || /^\s*<(!doctype|html)/i.test(text)

    throw new ApiError(
      looksLikeHtml
        ? 'The API returned an HTML page instead of patient data. The demo server appears to be unavailable right now.'
        : 'The API returned a response that could not be read as JSON.',
      { status: response.status, kind: looksLikeHtml ? 'html' : 'invalid-json' },
    )
  }
}

/**
 * Loads bundled sample patients for previewing the UI. Used when
 * VITE_USE_MOCK=true or when the user explicitly chooses sample data from
 * the error state while the live API is unavailable.
 */
export async function loadSamplePatients() {
  const { mockPatients } = await import('./mockPatients.js')
  await new Promise((resolve) => setTimeout(resolve, 400))
  return mockPatients
}

/**
 * Fetches patients from the local Patient Management API backend.
 * The backend owns the external API credentials and upstream request;
 * the browser only talks to `${API_BASE_URL}/api/patients`.
 */
export async function fetchPatients({ signal } = {}) {
  if (import.meta.env.VITE_USE_MOCK === 'true') {
    return loadSamplePatients()
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  const onAbort = () => controller.abort()
  signal?.addEventListener('abort', onAbort, { once: true })

  try {
    const response = await fetch(buildUrl(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })

    const payload = await readJson(response)

    if (!response.ok || payload?.success === false) {
      const message =
        [payload?.message, payload?.error].filter(Boolean).join(' — ') ||
        `The API responded with status ${response.status} ${response.statusText}.`.trim()
      throw new ApiError(message, { status: response.status, kind: 'http' })
    }

    const list = findPatientList(payload)

    if (!list) {
      throw new ApiError(payload?.message || 'The API response did not contain a patient list.', {
        status: response.status,
        kind: 'shape',
      })
    }

    return list.map(normalizePatient)
  } catch (error) {
    if (error instanceof ApiError) throw error
    if (error?.name === 'AbortError') {
      if (signal?.aborted) throw error
      throw new ApiError('The request timed out. Please try again.', {
        kind: 'timeout',
      })
    }
    throw new ApiError(
      'Could not reach the API. Check your connection and try again.',
      { kind: 'network' },
    )
  } finally {
    clearTimeout(timeout)
    signal?.removeEventListener('abort', onAbort)
  }
}
