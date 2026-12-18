const { AppError, sendSuccess } = require('../utils/responseHandler');
const { fetchPatients } = require('../services/patientService');

const INTEGER_PATTERN = /^\d+$/;

function getHealth(req, res) {
  return res.status(200).json({
    success: true,
    message: 'Patient Management API is running',
  });
}

function validatePatientQuery(query) {
  const fields = ['user_id', 'clinic_id', 'page_no'];
  const missing = fields.filter((field) => {
    const value = query[field];
    return value === undefined || (typeof value === 'string' && value.trim() === '');
  });

  if (missing.length > 0) {
    throw new AppError(400, 'Missing required query parameter', {
      error: `Missing required query parameter(s): ${missing.join(', ')}`,
    });
  }

  for (const field of ['user_id', 'clinic_id']) {
    const raw = query[field];
    const value = typeof raw === 'string' ? raw.trim() : '';
    if (!INTEGER_PATTERN.test(value) || Number.parseInt(value, 10) < 1) {
      throw new AppError(400, 'Invalid query parameter', {
        error: `Query parameter '${field}' must be a positive integer`,
      });
    }
  }

  const rawPageNo = query.page_no;
  const pageNoText = typeof rawPageNo === 'string' ? rawPageNo.trim() : '';
  if (!INTEGER_PATTERN.test(pageNoText)) {
    throw new AppError(400, 'Invalid page number', {
      error: "Query parameter 'page_no' must be a non-negative integer",
    });
  }

  const userId = Number.parseInt(query.user_id.trim(), 10);
  const clinicId = Number.parseInt(query.clinic_id.trim(), 10);
  const pageNo = Number.parseInt(pageNoText, 10);

  if (![userId, clinicId, pageNo].every(Number.isSafeInteger)) {
    throw new AppError(400, 'Invalid query parameter', {
      error: 'Query parameters must be valid integers',
    });
  }

  return { userId, clinicId, pageNo };
}

async function getPatients(req, res, next) {
  try {
    const { userId, clinicId, pageNo } = validatePatientQuery(req.query);
    const { patients, pagination } = await fetchPatients({ userId, clinicId, pageNo });

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Patients fetched successfully',
      data: patients,
      pagination,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { getHealth, getPatients, validatePatientQuery };
