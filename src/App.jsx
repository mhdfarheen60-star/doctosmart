import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchPatients, loadSamplePatients } from './api/patients'
import PatientTable from './components/PatientTable'
import './App.css'

const STATUS = {
  LOADING: 'loading',
  SUCCESS: 'success',
  ERROR: 'error',
}

function RefreshIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none">
      <path
        d="M20 11a8 8 0 1 0-2.34 5.66M20 4v7h-7"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function AlertIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none">
      <path
        d="M12 8v5m0 3.5v.01M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function App() {
  const [patients, setPatients] = useState([])
  const [status, setStatus] = useState(STATUS.LOADING)
  const [error, setError] = useState(null)
  const [query, setQuery] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [isSample, setIsSample] = useState(false)
  const [sampleLoading, setSampleLoading] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    fetchPatients({ signal: controller.signal })
      .then((list) => {
        if (!active) return
        setPatients(list)
        setIsSample(false)
        setStatus(STATUS.SUCCESS)
      })
      .catch((err) => {
        if (!active || err?.name === 'AbortError') return
        setError(err)
        setStatus(STATUS.ERROR)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [reloadKey])

  const reload = useCallback(() => {
    setError(null)
    setIsSample(false)
    setStatus(STATUS.LOADING)
    setReloadKey((key) => key + 1)
  }, [])

  const showSample = useCallback(async () => {
    setSampleLoading(true)
    try {
      const list = await loadSamplePatients()
      setPatients(list)
      setError(null)
      setIsSample(true)
      setStatus(STATUS.SUCCESS)
    } finally {
      setSampleLoading(false)
    }
  }, [])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return patients
    return patients.filter((patient) =>
      [patient.regId, patient.name, patient.gender, patient.age, patient.mobile, patient.address]
        .join(' ')
        .toLowerCase()
        .includes(needle),
    )
  }, [patients, query])

  const isLoading = status === STATUS.LOADING
  const isError = status === STATUS.ERROR
  const isSuccess = status === STATUS.SUCCESS
  const hasPatients = patients.length > 0
  const isFiltering = query.trim().length > 0

  let meta = 'Fetching records…'
  if (isSuccess) {
    meta = isFiltering
      ? `Showing ${filtered.length} of ${patients.length} patients`
      : `${patients.length} ${patients.length === 1 ? 'patient' : 'patients'} found`
    if (isSample) meta = `Sample data · ${meta}`
  } else if (isError) {
    meta = 'Records unavailable'
  }

  return (
    <div className="app">
      <div className="app__glow" aria-hidden="true" />

      <header className="topbar">
        <div className="brand">
          <span className="brand__mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none">
              <path
                d="M12 5v14M5 12h14"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </svg>
          </span>
          <div className="brand__text">
            <span className="brand__eyebrow">DoctoSmart</span>
            <span className="brand__name">Patient Directory</span>
          </div>
        </div>

        <button
          type="button"
          className={`button${isLoading ? ' is-loading' : ''}`}
          onClick={reload}
          disabled={isLoading}
        >
          <RefreshIcon />
          {isLoading ? 'Refreshing…' : 'Refresh'}
        </button>
      </header>

      <main className="card">
        <div className="card__head">
          <div>
            <h1>Patients</h1>
            <p className="card__meta" role="status" aria-live="polite">
              {meta}
            </p>
          </div>

          <label className={`search${!hasPatients ? ' is-disabled' : ''}`}>
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none">
              <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.8" />
              <path d="m16 16 4.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <span className="sr-only">Search patients</span>
            <input
              type="search"
              placeholder="Search patients…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              disabled={!hasPatients || isLoading}
            />
          </label>
        </div>

        <div className="card__body">
          {isSample && (
            <div className="notice" role="note">
              <span>You’re viewing sample data because the live API is unavailable.</span>
              <button type="button" className="link-button" onClick={reload}>
                Retry live API
              </button>
            </div>
          )}

          {isLoading && (
            <div className="state state--loading" role="status" aria-live="polite">
              <span className="spinner" aria-hidden="true" />
              <p className="state__title">Loading patients…</p>
              <p className="state__text">Fetching records from the clinic database.</p>
            </div>
          )}

          {isError && (
            <div className="state state--error" role="alert">
              <span className="state__icon" aria-hidden="true">
                <AlertIcon />
              </span>
              <p className="state__title">We couldn’t load the patients</p>
              <p className="state__text">{error?.message}</p>
              <div className="state__actions">
                <button type="button" className="button button--primary" onClick={reload}>
                  Try again
                </button>
                <button
                  type="button"
                  className="button"
                  onClick={showSample}
                  disabled={sampleLoading}
                >
                  {sampleLoading ? 'Loading sample…' : 'Show sample data'}
                </button>
              </div>
              <p className="state__hint">
                Or preview the table with bundled sample patients while the server is down.
              </p>
            </div>
          )}

          {isSuccess && !hasPatients && (
            <div className="state" role="status">
              <p className="state__title">No patients found</p>
              <p className="state__text">
                There are no records for this clinic yet. Try refreshing in a moment.
              </p>
            </div>
          )}

          {isSuccess && hasPatients && filtered.length === 0 && (
            <div className="state" role="status">
              <p className="state__title">No matches</p>
              <p className="state__text">
                No patient matches “{query.trim()}”.{' '}
                <button type="button" className="link-button" onClick={() => setQuery('')}>
                  Clear search
                </button>
              </p>
            </div>
          )}

          {isSuccess && hasPatients && filtered.length > 0 && (
            <PatientTable patients={filtered} />
          )}
        </div>
      </main>

      <footer className="footnote">
        <span>Clinic #1 · User #1</span>
        <span className="footnote__dot" aria-hidden="true" />
        <span>Source: Patient Management API</span>
      </footer>
    </div>
  )
}

export default App
