const Prediction = require('../models/Prediction');
const User = require('../models/User');
const { sendFraudAlert } = require('../services/emailService');

// ─── POST /api/predict/single ───
// Calls NVIDIA NIM directly for fraud probability (0-100%), saves to DB
exports.predictSingleTransaction = async (req, res) => {
    try {
        const { transactionDateTime, Amount, Time, ...vFeatures } = req.body;
        const userId = req.userId;

        if (!Amount && Amount !== 0) {
            return res.status(400).json({ error: 'Amount is required' });
        }

        if (parseFloat(Amount) < 0) {
            return res.status(400).json({ error: 'Amount cannot be negative' });
        }

        const apiKey = process.env.NVIDIA_NIM_API_KEY;
        if (!apiKey) {
            return res.status(500).json({ error: 'NVIDIA_NIM_API_KEY not configured' });
        }

        // Build feature summary for the prompt
        const featureEntries = Object.entries(vFeatures)
            .filter(([k]) => k.startsWith('V'))
            .map(([k, v]) => `${k}: ${parseFloat(v).toFixed(4)}`)
            .join(', ');

        const txDate = transactionDateTime ? new Date(transactionDateTime) : new Date();
        const hour = txDate.getHours();
        const timeLabel = `${txDate.toLocaleDateString()} at ${txDate.toLocaleTimeString()} (hour: ${hour}:00)`;

        const prompt = `You are a senior bank fraud analyst. Your job is to be ACCURATE and UNBIASED — not to flag everything as fraud.

## Critical calibration:
Real-world fraud rate is only 0.17% of all transactions. Most transactions you see are LEGITIMATE. Default to legitimate unless the evidence is clear.

## Scoring scale:
- 0–15: Clearly legitimate (normal PCA values, normal time/amount)
- 16–35: Minor anomaly, almost certainly fine
- 36–60: Genuinely suspicious — something feels off but could go either way
- 61–80: Multiple red flags — likely fraud, needs review
- 81–100: Near-certain fraud — multiple strong signals all pointing the same direction
- prediction = "Fraudulent" ONLY if fraudProbability > 60

## Green flags (push score DOWN):
- All PCA values between -3 and +3 → very safe
- V14 between -3 and +3 → strong legitimacy signal
- Normal business hours (7AM–10PM)
- Amount between ₹10 and ₹2000 → totally typical

## Red flags (push score UP — need MULTIPLE to matter):
- V14 < -5 or V4 < -5 or V12 < -5 → strongest fraud indicators
- V10, V11 extremely negative alongside other extreme values
- Amount < ₹2 (card testing) or > ₹8000 at 12AM–5AM
- 3+ PCA features with absolute value > 5 simultaneously

## Transaction:
- Amount: ₹${parseFloat(Amount).toFixed(2)}
- Time: ${timeLabel}
- PCA Features (V1–V28): ${featureEntries || 'all near zero — strong legitimacy signal'}

Respond ONLY in this exact JSON (no markdown):
{
  "fraudProbability": <number 0-100>,
  "prediction": "<Fraudulent or Legitimate>",
  "summary": "<2-3 sentences — honest, balanced, written like a thoughtful human analyst. If it looks fine, say so plainly.>",
  "detailed_analysis": "<4-5 sentences — mention which specific PCA values you noticed, why they do or don't concern you, and how the time and amount fit the overall picture.>",
  "risk_factors": [
    {
      "factor_name": "<short name>",
      "description": "<1-2 conversational sentences in plain English — if this is a low risk factor, say it's minor>",
      "severity": "<HIGH or MEDIUM or LOW>",
      "recommendation": "<practical, proportionate action>"
    }
  ],
  "recommendation": "<Block and investigate / Flag for review / Allow with monitoring / Safe to process>"
}

Give 3-4 risk_factors (can include legitimacy factors with LOW severity). Be honest — if the transaction looks clean, give a low score and say why. fraudProbability must be 0-100.`;

        const NIM_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';
        const maxRetries = 3;

        let nimResult = null;

        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                // console.log(`🤖 NVIDIA NIM predict attempt ${attempt}/${maxRetries}...`);

                const response = await fetch(NIM_URL, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${apiKey}`
                    },
                    body: JSON.stringify({
                        model: 'meta/llama-3.1-8b-instruct',
                        messages: [{ role: 'user', content: prompt }],
                        temperature: 0.3,
                        max_tokens: 1200
                    })
                });

                if (response.status === 429) {
                    const wait = Math.pow(2, attempt) * 1000;
                    console.warn(`⏳ Rate limited. Retrying in ${wait / 1000}s...`);
                    if (attempt < maxRetries) {
                        await new Promise(r => setTimeout(r, wait));
                        continue;
                    }
                    return res.status(429).json({ error: 'NVIDIA NIM rate limit exceeded' });
                }

                if (!response.ok) {
                    const errData = await response.json().catch(() => ({}));
                    console.error(`NVIDIA NIM error ${response.status}:`, errData?.error?.message || '');
                    if (attempt === maxRetries) {
                        return res.status(response.status).json({ error: errData?.error?.message || 'NIM API error' });
                    }
                    await new Promise(r => setTimeout(r, 2000));
                    continue;
                }

                const data = await response.json();
                let text = data?.choices?.[0]?.message?.content || '';

                // Strip markdown code fences if present
                text = text.trim();
                if (text.startsWith('```')) {
                    text = text.split('\n').filter(l => !l.trim().startsWith('```')).join('\n').trim();
                }

                nimResult = JSON.parse(text);
                console.log(`✅ NVIDIA NIM prediction: ${nimResult.prediction} (${nimResult.fraudProbability}%)`);
                break;

            } catch (err) {
                console.error(`NVIDIA NIM attempt ${attempt} failed:`, err.message);
                if (attempt === maxRetries) {
                    return res.status(500).json({ error: 'Failed to get AI prediction after retries' });
                }
                await new Promise(r => setTimeout(r, 2000));
            }
        }

        if (!nimResult) {
            return res.status(500).json({ error: 'Unexpected error: no result from NVIDIA NIM' });
        }

        const fraudProbability = Math.min(100, Math.max(0, parseFloat(nimResult.fraudProbability) || 0));
        const isFraud = nimResult.prediction === 'Fraudulent';

        // Save to MongoDB
        const saved = await Prediction.create({
            userId,
            transactionDateTime: txDate,
            amount: parseFloat(Amount),
            features: { Time: parseFloat(Time) || 0, Amount: parseFloat(Amount), ...vFeatures },
            fraudProbability,
            isFraud,
            prediction: nimResult.prediction,
            aiSummary: nimResult.summary || '',
            detailedAnalysis: nimResult.detailed_analysis || '',
            riskFactors: nimResult.risk_factors || [],
            recommendation: nimResult.recommendation || ''
        });

        console.log(`💾 Prediction saved to DB: ${saved._id}`);

        // Send email alert to user's registered email if fraud detected
        let alertStatus = null;
        if (isFraud) {
            console.log('🚨 Fraud detected! Fetching user email for alert...');
            let recipientEmail = null;
            try {
                const user = await User.findById(userId).select('email').lean();
                recipientEmail = user?.email || null;
                console.log(`📧 Sending fraud alert to user email: ${recipientEmail}`);
            } catch (e) {
                console.warn('⚠️ Could not fetch user email:', e.message);
            }

            alertStatus = await sendFraudAlert({
                transactionData: { Amount: parseFloat(Amount), Time: parseFloat(Time) || 0 },
                probability: fraudProbability / 100,
                explanation: {
                    summary: nimResult.summary,
                    risk_factors: nimResult.risk_factors || []
                },
                temporalAnalysis: {
                    risk_level: hour < 5 || hour >= 22 ? 'HIGH' : 'LOW',
                    risk_score: hour < 5 || hour >= 22 ? 0.6 : 0.1,
                    hour_of_day: hour
                },
                recipientEmail
            });
        }

        return res.json({
            predictionId: saved._id,
            prediction: nimResult.prediction,
            fraudProbability,
            isFraud,
            summary: nimResult.summary,
            detailed_analysis: nimResult.detailed_analysis,
            risk_factors: nimResult.risk_factors || [],
            recommendation: nimResult.recommendation,
            transactionDateTime: txDate,
            alert_status: alertStatus
        });

    } catch (err) {
        console.error('🔥 predictSingleTransaction error:', err);
        return res.status(500).json({ error: err.message });
    }
};


// ─── GET /api/predict/history ───
// Returns all predictions for the logged-in user (newest first)
exports.getUserHistory = async (req, res) => {
    try {
        const predictions = await Prediction.find({ userId: req.userId })
            .sort({ createdAt: -1 })
            .select('-features.__v')
            .lean();

        return res.json({ history: predictions, count: predictions.length });
    } catch (err) {
        console.error('🔥 getUserHistory error:', err);
        return res.status(500).json({ error: err.message });
    }
};
