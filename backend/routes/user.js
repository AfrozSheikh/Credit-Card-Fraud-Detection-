const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const User = require('../models/User');

/**
 * GET /api/user/settings
 * Returns current user settings (transactionLimit, name, email)
 */
router.get('/settings', auth, async (req, res) => {
    try {
        const user = await User.findById(req.userId).select('name email transactionLimit').lean();
        if (!user) return res.status(404).json({ error: 'User not found' });
        return res.json({
            name: user.name,
            email: user.email,
            transactionLimit: user.transactionLimit ?? null
        });
    } catch (err) {
        console.error('🔥 GET /user/settings error:', err);
        return res.status(500).json({ error: err.message });
    }
});

/**
 * PUT /api/user/settings
 * Update transactionLimit for the logged-in user
 * Body: { transactionLimit: number | null }
 */
router.put('/settings', auth, async (req, res) => {
    try {
        const { transactionLimit } = req.body;

        // Allow null to remove limit, or a positive number
        if (transactionLimit !== null && transactionLimit !== undefined) {
            const val = parseFloat(transactionLimit);
            if (isNaN(val) || val < 10000) {
                return res.status(400).json({ error: 'Minimum transaction limit is ₹10,000.' });
            }
            if (val > 5000000) {
                return res.status(400).json({ error: 'Maximum transaction limit is ₹50,00,000.' });
            }
        }

        const updated = await User.findByIdAndUpdate(
            req.userId,
            { transactionLimit: transactionLimit === null ? null : parseFloat(transactionLimit) },
            { new: true }
        ).select('name email transactionLimit');

        return res.json({
            message: transactionLimit === null
                ? 'Transaction limit removed successfully.'
                : `Transaction limit set to ₹${parseFloat(transactionLimit).toFixed(2)}.`,
            transactionLimit: updated.transactionLimit
        });
    } catch (err) {
        console.error('🔥 PUT /user/settings error:', err);
        return res.status(500).json({ error: err.message });
    }
});

module.exports = router;
