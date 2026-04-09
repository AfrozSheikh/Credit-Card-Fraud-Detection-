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
        // console.log('⚠️ SMTP not configured — transaction alerts will log to console only');
    }
}

// Initialize on first require
initTransporter();

/**
 * Send a transaction alert email for ALL predictions (fraud or legitimate)
 */
async function sendTransactionAlert({ transactionData, probability, isFraud, prediction, userLimit, explanation, temporalAnalysis, recipientEmail }) {
    const to = recipientEmail || process.env.ALERT_EMAIL_TO || null;
    const probPct = (probability * 100).toFixed(2);
    const amtVal = parseFloat(transactionData.Amount || 0);
    const amountDisplay = `₹${amtVal.toFixed(2)}`;
    const limitVal = userLimit ?? 50000;
    const limitDisplay = `₹${parseFloat(limitVal).toFixed(2)}`;
    const limitUsedPct = ((amtVal / limitVal) * 100).toFixed(1);
    const limitColor = parseFloat(limitUsedPct) >= 80 ? '#ff6b6b' : parseFloat(limitUsedPct) >= 50 ? '#ffb347' : '#6bffb8';

    // ─── Risk Factors HTML ───
    let riskFactorsHtml = '';
    if (explanation && explanation.risk_factors && explanation.risk_factors.length > 0) {
        riskFactorsHtml = explanation.risk_factors.map((f, idx) => `
      <tr style="background:${idx % 2 === 0 ? '#1a1a2e' : '#13132a'};">
        <td style="padding:10px 12px;border-bottom:1px solid #2a2a3e;color:${f.severity === 'HIGH' ? '#ff6b6b' : f.severity === 'MEDIUM' ? '#ffb347' : '#6bffb8'};font-weight:600;font-size:13px;">
          ${f.severity === 'HIGH' ? '🔴' : f.severity === 'MEDIUM' ? '🟡' : '🟢'} ${f.factor_name || 'N/A'}
        </td>
        <td style="padding:10px 12px;border-bottom:1px solid #2a2a3e;color:#c8c8d8;font-size:13px;">${f.description}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #2a2a3e;text-align:center;">
          <span style="background:${f.severity === 'HIGH' ? '#c0392b' : f.severity === 'MEDIUM' ? '#d68910' : '#1e8449'};
                       color:white;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:700;letter-spacing:0.5px;">${f.severity}</span>
        </td>
        <td style="padding:10px 12px;border-bottom:1px solid #2a2a3e;color:#f9ca24;font-size:12px;">${f.recommendation || '—'}</td>
      </tr>
    `).join('');
    }

    // ─── Temporal HTML ───
    let temporalHtml = '';
    if (temporalAnalysis) {
        const tColor = temporalAnalysis.risk_level === 'HIGH' ? '#ff4444' : '#ff9800';
        temporalHtml = `
      <div style="background:#1a1a2e;border-radius:10px;padding:14px 18px;margin:14px 0;border-left:4px solid ${tColor};">
        <p style="color:${tColor};font-weight:700;margin:0 0 6px 0;font-size:14px;">⏰ Temporal Risk Analysis</p>
        <p style="color:#c8c8d8;margin:3px 0;font-size:13px;">Risk Level: <strong style="color:${tColor};">${temporalAnalysis.risk_level}</strong></p>
        <p style="color:#c8c8d8;margin:3px 0;font-size:13px;">Risk Score: <strong>${(temporalAnalysis.risk_score * 100).toFixed(0)}%</strong></p>
        <p style="color:#c8c8d8;margin:3px 0;font-size:13px;">Hour of Day: <strong>~${temporalAnalysis.hour_of_day}:00</strong></p>
      </div>
    `;
    }

    // ─── Header color based on result ───
    const headerBg = isFraud
        ? 'linear-gradient(135deg,#c0392b,#8b0000)'
        : 'linear-gradient(135deg,#1a6b3a,#0e4d2a)';
    const headerIcon = isFraud ? '🚨' : '✅';
    const headerTitle = isFraud ? 'FRAUD ALERT' : 'TRANSACTION CONFIRMED';
    const headerSub = isFraud ? 'Suspicious Transaction Detected' : 'Transaction Successfully Processed';
    const badgeBg = isFraud ? '#c0392b' : '#1a8a4a';
    const accentColor = isFraud ? '#ff6b6b' : '#6bffb8';
    const predictionColor = isFraud ? '#ff4444' : '#4dff91';

    const htmlBody = `
  <div style="font-family:'Segoe UI',Arial,sans-serif;max-width:640px;margin:0 auto;background:#0f0f23;color:#e0e0e0;border-radius:14px;overflow:hidden;box-shadow:0 8px 32px rgba(0,0,0,0.5);">

    <!-- ── Header ── -->
    <div style="background:${headerBg};padding:28px 24px;text-align:center;">
      <p style="color:rgba(255,255,255,0.95);font-size:16px;font-weight:600;margin:0 0 4px 0;letter-spacing:0.3px;">
        ❓ Is this transaction made by you?
      </p>
      <h1 style="color:white;margin:6px 0 0;font-size:26px;letter-spacing:1px;">${headerIcon} ${headerTitle}</h1>
      <p style="color:rgba(255,255,255,0.8);margin:8px 0 0;font-size:13px;">${headerSub}</p>
    </div>

    <!-- ── Body ── -->
    <div style="padding:24px;">

      <!-- Prediction badge -->
      <div style="text-align:center;margin-bottom:20px;">
        <span style="background:${badgeBg};color:white;padding:8px 28px;border-radius:20px;font-size:17px;font-weight:700;display:inline-block;">
          ${prediction} — ${probPct}% Fraud Probability
        </span>
      </div>

      <!-- ── Model Output Section ── -->
      <div style="background:#151530;border-radius:12px;padding:18px;margin:16px 0;border:1px solid #2a2a4a;">
        <h3 style="color:${accentColor};margin:0 0 14px 0;font-size:15px;border-bottom:1px solid #2a2a4a;padding-bottom:8px;">
          🤖 AI Model Output
        </h3>

        <!-- Prediction row -->
        <table style="width:100%;border-collapse:collapse;margin-bottom:10px;">
          <tr>
            <td style="color:#888;font-size:13px;padding:4px 0;width:160px;">Prediction</td>
            <td style="color:${predictionColor};font-weight:700;font-size:14px;">${prediction}</td>
          </tr>
          <tr>
            <td style="color:#888;font-size:13px;padding:4px 0;">Fraud Probability</td>
            <td style="color:white;font-weight:600;font-size:14px;">${probPct}%</td>
          </tr>
          <tr>
            <td style="color:#888;font-size:13px;padding:4px 0;">Amount</td>
            <td style="color:white;font-weight:600;font-size:14px;">${amountDisplay}</td>
          </tr>
          <tr>
            <td style="color:#888;font-size:13px;padding:4px 0;">Transaction Time</td>
            <td style="color:white;font-size:13px;">${transactionData.Time || 0} seconds</td>
          </tr>
          <tr style="background:rgba(255,165,0,0.08);">
            <td style="color:#888;font-size:13px;padding:6px 0;">Account Limit</td>
            <td style="color:#ffb347;font-weight:700;font-size:14px;">${limitDisplay}</td>
          </tr>
          <tr style="background:rgba(255,165,0,0.08);">
            <td style="color:#888;font-size:13px;padding:6px 0 4px;">Limit Used</td>
            <td style="color:${limitColor};font-weight:700;font-size:14px;">${limitUsedPct}% of limit</td>
          </tr>
          <tr>
            <td style="color:#888;font-size:13px;padding:4px 0;">Analysed At</td>
            <td style="color:white;font-size:13px;">${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST</td>
          </tr>
        </table>

        <!-- Summary -->
        ${explanation && explanation.summary ? `
        <div style="background:#1a1a38;border-radius:8px;padding:12px 14px;margin:10px 0;border-left:3px solid ${accentColor};">
          <p style="color:#aaa;font-size:11px;text-transform:uppercase;font-weight:600;margin:0 0 5px;">Summary</p>
          <p style="color:#d4d4e8;font-size:13px;margin:0;line-height:1.6;">${explanation.summary}</p>
        </div>
        ` : ''}

        <!-- Detailed Analysis -->
        ${explanation && explanation.detailed_analysis ? `
        <div style="background:#1a1a38;border-radius:8px;padding:12px 14px;margin:10px 0;border-left:3px solid #7c6bff;">
          <p style="color:#aaa;font-size:11px;text-transform:uppercase;font-weight:600;margin:0 0 5px;">Detailed Analysis</p>
          <p style="color:#c8c8d8;font-size:13px;margin:0;line-height:1.6;">${explanation.detailed_analysis}</p>
        </div>
        ` : ''}
      </div>

      ${temporalHtml}

      <!-- ── Risk Factors Table ── -->
      ${riskFactorsHtml ? `
      <div style="margin:16px 0;">
        <h3 style="color:#c8c8d8;font-size:14px;margin:0 0 8px 0;text-transform:uppercase;letter-spacing:0.5px;">⚠️ Risk Factors</h3>
        <table style="width:100%;border-collapse:collapse;background:#13132a;border-radius:10px;overflow:hidden;">
          <thead>
            <tr style="background:#0f0f1f;">
              <th style="padding:10px 12px;text-align:left;color:#666;font-size:11px;text-transform:uppercase;letter-spacing:0.5px;">Factor</th>
              <th style="padding:10px 12px;text-align:left;color:#666;font-size:11px;text-transform:uppercase;letter-spacing:0.5px;">Description</th>
              <th style="padding:10px 12px;text-align:center;color:#666;font-size:11px;text-transform:uppercase;letter-spacing:0.5px;">Severity</th>
              <th style="padding:10px 12px;text-align:left;color:#666;font-size:11px;text-transform:uppercase;letter-spacing:0.5px;">Recommendation</th>
            </tr>
          </thead>
          <tbody>${riskFactorsHtml}</tbody>
        </table>
      </div>
      ` : ''}

      <!-- ── Recommendation ── -->
      ${explanation && explanation.recommendation ? `
      <div style="background:${isFraud ? 'rgba(192,57,43,0.15)' : 'rgba(26,138,74,0.15)'};border:1px solid ${isFraud ? '#c0392b' : '#1a8a4a'};border-radius:10px;padding:14px 18px;margin:16px 0;display:flex;align-items:flex-start;gap:12px;">
        <span style="font-size:22px;">${isFraud ? '🛡️' : '✅'}</span>
        <div>
          <p style="color:#aaa;font-size:11px;text-transform:uppercase;font-weight:700;margin:0 0 4px;">Final Recommendation</p>
          <p style="color:${isFraud ? '#ff8080' : '#80ff9e'};font-size:14px;font-weight:700;margin:0;">${explanation.recommendation}</p>
        </div>
      </div>
      ` : ''}

      <!-- ── Footer ── -->
      <div style="text-align:center;margin-top:24px;padding-top:16px;border-top:1px solid #2a2a3e;">
        <p style="color:#555;font-size:12px;margin:4px 0;">If you did NOT make this transaction, please contact your bank immediately.</p>
        <p style="color:#444;font-size:11px;margin:4px 0;">This alert was generated by the AI Fraud Detection System</p>
        <p style="color:#444;font-size:11px;margin:4px 0;">${new Date().toISOString()}</p>
      </div>
    </div>
  </div>
  `;

    const subjectEmoji = isFraud ? '🚨' : '✅';
    const subjectLabel = isFraud ? 'FRAUD ALERT' : 'Transaction Alert';

    const mailOptions = {
        from: `"AI Fraud Detection" <${process.env.SMTP_USER || 'fraud-alerts@system.local'}>`,
        to: to || 'admin@localhost',
        subject: `${subjectEmoji} ${subjectLabel} — ${prediction} — ${probPct}% — ${amountDisplay}`,
        html: htmlBody
    };

    // If SMTP is configured, send real email
    if (transporter && to) {
        try {
            const info = await transporter.sendMail(mailOptions);
            console.log(`📧 Transaction alert email sent to ${to}: ${info.messageId}`);
            return { sent: true, to, messageId: info.messageId };
        } catch (err) {
            console.error('❌ Email send failed:', err.message);
            return { sent: false, error: err.message, fallback: 'console' };
        }
    }

    // Fallback: log to console
    // console.log('═══════════════════════════════════════════');
    // console.log(`${isFraud ? '🚨 FRAUD ALERT' : '✅ TRANSACTION ALERT'} (console fallback — no SMTP)`);
    // console.log(`   Prediction: ${prediction}`);
    // console.log(`   Probability: ${probPct}%`);
    // console.log(`   Amount: ${amountDisplay}`);
    // console.log(`   Time: ${transactionData.Time || '0'}s`);
    if (explanation) {
        // console.log(`   Summary: ${explanation.summary}`);
        // console.log(`   Recommendation: ${explanation.recommendation}`);
    }
    if (temporalAnalysis) {
        console.log(`   Temporal Risk: ${temporalAnalysis.risk_level} (${(temporalAnalysis.risk_score * 100).toFixed(0)}%)`);
    }
    console.log('═══════════════════════════════════════════');

    return { sent: false, fallback: 'console', reason: 'SMTP not configured or no recipient email' };
}

// Keep backward-compat alias
const sendFraudAlert = sendTransactionAlert;

module.exports = { sendFraudAlert, sendTransactionAlert };
