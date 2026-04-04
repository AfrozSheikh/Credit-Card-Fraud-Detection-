const nodemailer = require('nodemailer');

// Create reusable transporter
let transporter = null;

function initTransporter() {
    const host = process.env.SMTP_HOST;
    const port = process.env.SMTP_PORT;
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;

    if (host && user && pass) {
        transporter = nodemailer.createTransport({
            host,
            port: parseInt(port) || 587,
            secure: parseInt(port) === 465,
            auth: { user, pass }
        });
        console.log('📧 Email transporter configured with SMTP');
    } else {
        console.log('⚠️ SMTP not configured — fraud alerts will log to console only');
    }
}

// Initialize on first require
initTransporter();

/**
 * Send a fraud alert email
 */
async function sendFraudAlert({ transactionData, probability, explanation, temporalAnalysis, recipientEmail }) {
    const to = recipientEmail || process.env.ALERT_EMAIL_TO || null;
    const probPct = (probability * 100).toFixed(2);

    // Build risk factors HTML
    let riskFactorsHtml = '';
    if (explanation && explanation.risk_factors) {
        riskFactorsHtml = explanation.risk_factors.map(f => `
      <tr>
        <td style="padding:8px;border-bottom:1px solid #2a2a3e;color:#ff6b6b;font-weight:600;">${f.factor_name || f.feature || 'N/A'}</td>
        <td style="padding:8px;border-bottom:1px solid #2a2a3e;color:#e0e0e0;">${f.description}</td>
        <td style="padding:8px;border-bottom:1px solid #2a2a3e;text-align:center;">
          <span style="background:${f.severity === 'HIGH' ? '#ff4444' : f.severity === 'MEDIUM' ? '#ff9800' : '#4caf50'};
                       color:white;padding:2px 8px;border-radius:4px;font-size:11px;">${f.severity}</span>
        </td>
      </tr>
    `).join('');
    }

    // Build temporal info HTML
    let temporalHtml = '';
    if (temporalAnalysis) {
        temporalHtml = `
      <div style="background:#1a1a2e;border-radius:8px;padding:16px;margin:16px 0;border-left:4px solid #ff9800;">
        <h3 style="color:#ff9800;margin:0 0 8px 0;">⏰ Temporal Risk Analysis</h3>
        <p style="color:#e0e0e0;margin:4px 0;">Risk Level: <strong style="color:${temporalAnalysis.risk_level === 'HIGH' ? '#ff4444' : '#ff9800'}">${temporalAnalysis.risk_level}</strong></p>
        <p style="color:#e0e0e0;margin:4px 0;">Risk Score: <strong>${(temporalAnalysis.risk_score * 100).toFixed(0)}%</strong></p>
        <p style="color:#e0e0e0;margin:4px 0;">Hour of Day: <strong>~${temporalAnalysis.hour_of_day}:00</strong></p>
      </div>
    `;
    }

    const htmlBody = `
    <div style="font-family:'Segoe UI',Arial,sans-serif;max-width:600px;margin:0 auto;background:#0f0f23;color:#e0e0e0;border-radius:12px;overflow:hidden;">
      <!-- Header -->
      <div style="background:linear-gradient(135deg,#ff4444,#cc0000);padding:24px;text-align:center;">
        <h1 style="color:white;margin:0;font-size:24px;">🚨 FRAUD ALERT</h1>
        <p style="color:rgba(255,255,255,0.9);margin:8px 0 0;font-size:14px;">Suspicious Transaction Detected</p>
      </div>
      
      <!-- Body -->
      <div style="padding:24px;">
        <!-- Probability Badge -->
        <div style="text-align:center;margin-bottom:20px;">
          <span style="background:#ff4444;color:white;padding:8px 24px;border-radius:20px;font-size:18px;font-weight:bold;">
            ${probPct}% Fraud Probability
          </span>
        </div>

        <!-- Transaction Details -->
        <div style="background:#1a1a2e;border-radius:8px;padding:16px;margin:16px 0;border-left:4px solid #14b8a6;">
          <h3 style="color:#14b8a6;margin:0 0 8px 0;">💳 Transaction Details</h3>
          <p style="color:#e0e0e0;margin:4px 0;">Amount: <strong>₹${transactionData.Amount || '0.00'}</strong></p>
          <p style="color:#e0e0e0;margin:4px 0;">Time: <strong>${transactionData.Time || '0'} seconds</strong></p>
        </div>

        ${temporalHtml}

        <!-- AI Explanation -->
        ${explanation ? `
        <div style="background:#1a1a2e;border-radius:8px;padding:16px;margin:16px 0;border-left:4px solid #ff6b6b;">
          <h3 style="color:#ff6b6b;margin:0 0 8px 0;">🤖 AI Fraud Analysis</h3>
          <p style="color:#e0e0e0;margin:0 0 12px;">${explanation.summary || ''}</p>
          
          ${riskFactorsHtml ? `
          <table style="width:100%;border-collapse:collapse;">
            <tr style="background:#0f0f23;">
              <th style="padding:8px;text-align:left;color:#888;font-size:12px;">FEATURE</th>
              <th style="padding:8px;text-align:left;color:#888;font-size:12px;">RISK FACTOR</th>
              <th style="padding:8px;text-align:center;color:#888;font-size:12px;">SEVERITY</th>
            </tr>
            ${riskFactorsHtml}
          </table>
          ` : ''}
        </div>
        ` : ''}

        <!-- Footer -->
        <div style="text-align:center;margin-top:24px;padding-top:16px;border-top:1px solid #2a2a3e;">
          <p style="color:#888;font-size:12px;">This alert was generated by the AI Fraud Detection System</p>
          <p style="color:#888;font-size:12px;">${new Date().toISOString()}</p>
        </div>
      </div>
    </div>
  `;

    const mailOptions = {
        from: process.env.SMTP_USER || 'fraud-alerts@system.local',
        to: to || 'admin@localhost',
        subject: `🚨 FRAUD ALERT — ${probPct}% Probability — ₹${transactionData.Amount || '0.00'}`,
        html: htmlBody
    };

    // If SMTP is configured, send real email
    if (transporter && to) {
        try {
            const info = await transporter.sendMail(mailOptions);
            console.log(`📧 Fraud alert email sent to ${to}: ${info.messageId}`);
            return { sent: true, to, messageId: info.messageId };
        } catch (err) {
            console.error('❌ Email send failed:', err.message);
            return { sent: false, error: err.message, fallback: 'console' };
        }
    }

    // Fallback: log to console
    console.log('═══════════════════════════════════════════');
    console.log('🚨 FRAUD ALERT (console fallback — no SMTP)');
    console.log(`   Probability: ${probPct}%`);
    console.log(`   Amount: $${transactionData.Amount || '0.00'}`);
    console.log(`   Time: ${transactionData.Time || '0'}s`);
    if (explanation) {
        console.log(`   Explanation: ${explanation.summary}`);
    }
    if (temporalAnalysis) {
        console.log(`   Temporal Risk: ${temporalAnalysis.risk_level} (${(temporalAnalysis.risk_score * 100).toFixed(0)}%)`);
    }
    console.log('═══════════════════════════════════════════');

    return { sent: false, fallback: 'console', reason: 'SMTP not configured or no recipient email' };
}

module.exports = { sendFraudAlert };
