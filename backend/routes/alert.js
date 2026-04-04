const express = require('express');
const router = express.Router();
const { sendFraudAlert } = require('../services/emailService');

// Test endpoint — send a sample fraud alert
router.post('/test', async (req, res) => {
    try {
        const result = await sendFraudAlert({
            transactionData: { Amount: 999.99, Time: 3600 },
            probability: 0.95,
            explanation: {
                summary: "Test fraud alert — this is a sample alert to verify email delivery.",
                risk_factors: [
                    { feature: "V14", description: "High-risk indicator pattern", severity: "HIGH" },
                    { feature: "Amount", description: "Unusual transaction amount", severity: "MEDIUM" }
                ],
                confidence: "VERY HIGH"
            },
            temporalAnalysis: {
                risk_score: 0.35,
                risk_level: "ELEVATED",
                hour_of_day: 2
            },
            recipientEmail: req.body.email || null
        });
        res.json({ message: "Test alert processed", result });
    } catch (error) {
        console.error("Test alert error:", error.message);
        res.status(500).json({ error: "Test alert failed" });
    }
});

module.exports = router;
