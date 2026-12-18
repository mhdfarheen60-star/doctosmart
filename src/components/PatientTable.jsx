function initials(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return ''
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function genderTone(gender) {
  const value = gender.toLowerCase()
  if (value === 'male' || value === 'm') return 'male'
  if (value === 'female' || value === 'f') return 'female'
  return 'other'
}

function Placeholder() {
  return (
    <span className="cell-placeholder" aria-label="Not provided">
      -
    </span>
  )
}

function TextCell({ value }) {
  return value ? <span>{value}</span> : <Placeholder />
}

function PatientTable({ patients }) {
  return (
    <div className="table-wrap">
      <table className="patient-table">
        <caption className="sr-only">List of registered patients</caption>
        <thead>
          <tr>
            <th scope="col">Reg. ID</th>
            <th scope="col">Name</th>
            <th scope="col">Gender</th>
            <th scope="col" className="is-numeric">
              Age
            </th>
            <th scope="col">Mobile</th>
            <th scope="col">Address</th>
          </tr>
        </thead>
        <tbody>
          {patients.map((patient) => (
            <tr key={patient.id}>
              <td>
                <span className="reg-id">{patient.regId || <Placeholder />}</span>
              </td>
              <td>
                <div className="person">
                  {patient.name ? (
                    <span className="person__avatar" aria-hidden="true">
                      {initials(patient.name)}
                    </span>
                  ) : null}
                  <TextCell value={patient.name} />
                </div>
              </td>
              <td>
                {patient.gender ? (
                  <span className={`badge badge--${genderTone(patient.gender)}`}>
                    {patient.gender}
                  </span>
                ) : (
                  <Placeholder />
                )}
              </td>
              <td className="is-numeric">
                {patient.age === null || patient.age === undefined ? (
                  <Placeholder />
                ) : (
                  <span className="age">{patient.age}</span>
                )}
              </td>
              <td>
                {patient.mobile ? (
                  <a className="mobile-link" href={`tel:${patient.mobile.replace(/[^\d+]/g, '')}`}>
                    {patient.mobile}
                  </a>
                ) : (
                  <Placeholder />
                )}
              </td>
              <td className="address">
                <TextCell value={patient.address} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default PatientTable
