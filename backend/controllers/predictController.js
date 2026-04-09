const Prediction = require('../models/Prediction');
const User = require('../models/User');
const { sendTransactionAlert } = require('../services/emailService');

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

        // ─── Amount Limit Check ───
        let userDoc = null;
        try {
            userDoc = await User.findById(userId).select('email transactionLimit name').lean();
        } catch (e) {
            console.warn('⚠️ Could not fetch user doc:', e.message);
        }

        if (userDoc && userDoc.transactionLimit !== null && userDoc.transactionLimit !== undefined) {
            if (parseFloat(Amount) > userDoc.transactionLimit) {
                return res.status(403).json({
                    error: `Transaction amount ₹${parseFloat(Amount).toFixed(2)} exceeds your set limit of ₹${parseFloat(userDoc.transactionLimit).toFixed(2)}. Please update your limit in Settings to proceed.`,
                    limitExceeded: true,
                    limit: userDoc.transactionLimit
                });
            }
        }

        const apiKey = process.env.NVIDIA_NIM_API_KEY;
        if (!apiKey) {
            return res.status(500).json({ error: 'NVIDIA_NIM_API_KEY not configured' });
        }

        // Only extract the 8 most fraud-predictive PCA features (reduces prompt size)
        const KEY_FEATURES = ['V4', 'V7', 'V10', 'V11', 'V12', 'V14', 'V17', 'V3'];
        const featureEntries = KEY_FEATURES
            .map(k => `${k}:${parseFloat(vFeatures[k] || 0).toFixed(2)}`)
            .join(' ');

        // Use the exact datetime sent from the frontend
        const txDate = transactionDateTime ? new Date(transactionDateTime) : new Date();
        const hour = txDate.getHours();
        const txTimeStr = txDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
        const txDateStr = txDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
        const isNight = hour >= 22 || hour < 6;
        const processingTime = parseFloat(Time) || 0;

        const userLimit = userDoc?.transactionLimit ?? 50000;
        const amtVal = parseFloat(Amount);
        const limitPct = ((amtVal / userLimit) * 100).toFixed(1); // % of user's own limit

        const prompt = `You are a fraud detection AI. Classify this transaction as Fraudulent or Legitimate using ALL signals below.

ACCOUNT CONTEXT:
- User's own transaction limit: Rs.${userLimit.toFixed(2)}
- This transaction is ${limitPct}% of their limit

AMOUNT RISK (relative to user limit or if it is greater than 50000 then give it fraud directly ):
- Amount > 90% of limit at night (${isNight ? 'YES — NIGHT' : 'no — day'}): HIGH fraud signal
- Amount > 80% of limit: MEDIUM fraud signal  
- Amount > 50% of limit + night: MEDIUM fraud signal
- Amount very small (< Rs.2): card-testing fraud signal

PCA FRAUD SIGNALS (from real credit card fraud data):
- V14<-5: critical | V4<-4 or V12<-5 or V10<-5: high | V11<-4 or V17<-5 or V3<-5: medium | V7 outside [-5,5]: medium
- 3+ features with abs value >5: strong fraud

LEGITIMACY: all PCA in [-3,3] + day hours + amount <40% of limit = likely legitimate

RULE: fraudProbability>=50 → Fraudulent, else Legitimate

TRANSACTION:
- Date/Time: ${txDateStr} ${txTimeStr} (hour:${hour}, ${isNight ? 'NIGHT' : 'day'})
- Amount: Rs.${amtVal.toFixed(2)} (${limitPct}% of account limit)
- Processing time: ${processingTime}s
- PCA (8 key features): ${featureEntries}

Respond ONLY with valid JSON (no markdown, no extra text):
{"fraudProbability":<0-100>,"prediction":"<Fraudulent|Legitimate>","summary":"<2 sentences stating key signals>","detailed_analysis":"<3 sentences referencing actual values and limit context>","risk_factors":[{"factor_name":"<feature or Amount or Time>","description":"<actual value and why it matters relative to limit>","severity":"<HIGH|MEDIUM|LOW>","recommendation":"<action>"}],"recommendation":"<Block and investigate|Flag for review|Allow with monitoring|Safe to process>"}
Give exactly 3 risk_factors. Always mention the amount-to-limit ratio in analysis.`;




        const NIM_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';
        const maxRetries = 3;

        let nimResult = null;

        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                const response = await fetch(NIM_URL, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${apiKey}`
                    },
                    body: JSON.stringify({
                        model: 'meta/llama-3.3-70b-instruct',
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

        // ─── Send email alert for ALL transactions ───
        let alertStatus = null;
        const recipientEmail = userDoc?.email || null;
        // console.log(`📧 Sending transaction alert to: ${recipientEmail}`);

        alertStatus = await sendTransactionAlert({
            transactionData: { Amount: parseFloat(Amount), Time: parseFloat(Time) || 0 },
            probability: fraudProbability / 100,
            isFraud,
            prediction: nimResult.prediction,
            userLimit,
            explanation: {
                summary: nimResult.summary,
                detailed_analysis: nimResult.detailed_analysis,
                risk_factors: nimResult.risk_factors || [],
                recommendation: nimResult.recommendation
            },
            temporalAnalysis: {
                risk_level: hour < 5 || hour >= 22 ? 'HIGH' : 'LOW',
                risk_score: hour < 5 || hour >= 22 ? 0.6 : 0.1,
                hour_of_day: hour
            },
            recipientEmail
        });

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
        return res.status(500).json({ error: err.message });
    }
};
