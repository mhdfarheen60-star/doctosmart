const express = require('express');
const { getHealth, getPatients } = require('../controllers/patientController');

const router = express.Router();

router.get('/health', getHealth);
router.get('/patients', getPatients);

module.exports = router;
