// routes/paymentRoutes.js
const express = require('express');
const router = express.Router();
const { createPaymentIntent, confirmPayment } = require('../controller/paymentController');
const { authenticateUser } = require('../middleware/auth');

router.post('/create-intent', authenticateUser, createPaymentIntent);
router.post('/confirm', authenticateUser, confirmPayment);

module.exports = router;