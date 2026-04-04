const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { predictSingleTransaction, getUserHistory } = require('../controllers/predictController');

// POST /api/predict/single — NVIDIA NIM direct fraud prediction (auth required)
router.post('/single', auth, predictSingleTransaction);

// GET /api/predict/history — fetch user's prediction history (auth required)
router.get('/history', auth, getUserHistory);

module.exports = router;
