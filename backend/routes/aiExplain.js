const express = require('express');
const router = express.Router();

// ─── POST /api/ai-explain ───
// Calls NVIDIA NIM API to generate AI fraud analysis explanation
router.post('/', async (req, res) => {
    try {
        const { prediction, probability, explanation, temporal_analysis } = req.body;
        const topFeatures = explanation?.model_top_features || [];

        const apiKey = process.env.NVIDIA_NIM_API_KEY;
        if (!apiKey) {
            return res.status(500).json({ error: 'NVIDIA_NIM_API_KEY not configured in .env' });
        }

        const prompt = `You are an expert fraud analyst AI for a credit card fraud detection system.
Analyze the following transaction and provide an intelligent, detailed explanation.

## Transaction Data:
- **Prediction:** ${prediction}
- **Fraud Probability:** ${(probability * 100).toFixed(2)}%
- **Confidence Level:** ${explanation?.confidence || "N/A"}

## Top Contributing Features (from ML model):
${JSON.stringify(topFeatures, null, 2)}

## Temporal Risk:
${JSON.stringify(temporal_analysis, null, 2)}

## Instructions:
Provide your analysis in this JSON format ONLY (no markdown, no code blocks, just raw JSON):
{
  "summary": "A 2-3 sentence summary explaining why this transaction was classified this way. Be specific about the risk signals.",
  "detailed_analysis": "A detailed paragraph (4-6 sentences) explaining the fraud patterns detected and key risk indicators.",
  "risk_factors": [
    {
      "factor_name": "Name of risk factor",
      "description": "Detailed explanation of this risk signal",
      "severity": "HIGH or MEDIUM or LOW",
      "recommendation": "Brief action recommendation"
    }
  ],
  "recommendation": "Overall recommendation (e.g., 'Block and investigate', 'Flag for review', 'Allow with monitoring', 'Safe to process')"
}
Give exactly 3-5 risk factors. Be specific and analytical, not generic.`;

        const NIM_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';
        const maxRetries = 3;

        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                // console.log(`🤖 NVIDIA NIM attempt ${attempt}/${maxRetries}...`);

                const response = await fetch(NIM_URL, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${apiKey}`
                    },
                    body: JSON.stringify({
                        model: 'meta/llama-3.1-8b-instruct',
                        messages: [
                            { role: 'user', content: prompt }
                        ],
                        temperature: 0.7,
                        max_tokens: 1024
                    })
                });

                if (response.status === 429) {
                    const waitTime = Math.pow(2, attempt) * 1000;
                    // console.warn(`⏳ Rate limited (429). Retrying in ${waitTime / 1000}s...`);
                    if (attempt < maxRetries) {
                        await new Promise(r => setTimeout(r, waitTime));
                        continue;
                    }
                    // console.error('❌ NVIDIA NIM rate limit exceeded after all retries');
                    return res.status(429).json({ error: 'Rate limit exceeded' });
                }

                if (!response.ok) {
                    const errData = await response.json().catch(() => ({}));
                    // console.error('NVIDIA NIM API error:', response.status, errData?.error?.message || '');
                    return res.status(response.status).json({ error: errData?.error?.message || 'NIM API error' });
                }

                const data = await response.json();
                let text = data?.choices?.[0]?.message?.content || '';

                // Clean up markdown code blocks if present
                text = text.trim();
                if (text.startsWith('```')) {
                    text = text.split('\n').filter(l => !l.trim().startsWith('```')).join('\n');
                }

                const parsed = JSON.parse(text);
                // console.log('✅ NVIDIA NIM explanation received');
                return res.json(parsed);

            } catch (err) {
                // console.error(`NVIDIA NIM attempt ${attempt} failed:`, err.message);
                if (attempt === maxRetries) {
                    return res.status(500).json({ error: 'Failed to get AI explanation after retries' });
                }
                await new Promise(r => setTimeout(r, 2000));
            }
        }

        return res.status(500).json({ error: 'Unexpected error' });

    } catch (err) {
        // console.error('🔥 AI Explain error:', err);
        return res.status(500).json({ error: err.message });
    }
});

module.exports = router;
