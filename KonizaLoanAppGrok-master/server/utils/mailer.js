const nodemailer = require('nodemailer');
const path = require('path');
const fs = require('fs');
// Load logo helper for email branding
const { getLogoFiles } = require('./logoHelper');
// Load .env only when NOT on Railway to prevent local credentials from being used in production
(() => {
  const isOnRailway = !!(process.env.RAILWAY_STATIC_URL || process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_PROJECT_ID || process.env.RAILWAY);
  if (!isOnRailway) {
    try { 
      require('dotenv').config(); 
    } catch (e) { 
      /* ignore if not available */ 
    }
  }
})();

const {
  EMAIL_HOST,
  EMAIL_PORT,
  EMAIL_SECURE,
  EMAIL_USER,
  EMAIL_PASSWORD,
  EMAIL_FROM,
  EMAIL_DEBUG,
  EMAIL_FALLBACK,
  EMAIL_CONNECTION_TIMEOUT
} = process.env;

const connectionTimeout = EMAIL_CONNECTION_TIMEOUT ? parseInt(EMAIL_CONNECTION_TIMEOUT, 10) : 30000;

function buildTransportOptions(port, secure) {
  const opts = {
    host: EMAIL_HOST || 'localhost',
    port,
    secure: !!secure,
    auth: EMAIL_USER ? { user: EMAIL_USER, pass: EMAIL_PASSWORD } : undefined,
    tls: { rejectUnauthorized: false },
    connectionTimeout,
    // Ensure send attempts do not hang indefinitely
    greetingTimeout: Math.min(connectionTimeout, 15000),
    socketTimeout: connectionTimeout
  };
  // For STARTTLS prefer requireTLS
  if (port === 587) opts.requireTLS = true;
  return opts;
}

let primaryPort = EMAIL_PORT ? parseInt(EMAIL_PORT, 10) : undefined;
if (!primaryPort) primaryPort = 465; // prefer 465 when not specified
const primarySecure = (EMAIL_SECURE === 'true' || EMAIL_SECURE === '1' || EMAIL_SECURE === true) || (primaryPort === 465);

let transporter = nodemailer.createTransport(buildTransportOptions(primaryPort, primarySecure), { from: EMAIL_FROM });

// Attempt verify and try multiple fallback strategies
(async function verifyWithFallback() {
  // Try multiple strategies to find a working SMTP connection
  const strategies = [
    // Strategy 1: Primary settings from .env
    {
      name: "Primary Gmail SSL",
      options: buildTransportOptions(primaryPort, primarySecure)
    },
    // Strategy 2: Gmail alternate port
    {
      name: "Gmail alternate port",
      options: buildTransportOptions(primaryPort === 465 ? 587 : 465, primaryPort !== 465)
    },
    // Strategy 3: Gmail with TLS
    {
      name: "Gmail with TLS",
      options: {
        host: EMAIL_HOST || 'smtp.gmail.com',
        port: 587,
        secure: false,
        requireTLS: true,
        auth: EMAIL_USER ? { user: EMAIL_USER, pass: EMAIL_PASSWORD } : undefined,
        connectionTimeout: connectionTimeout,
        tls: { rejectUnauthorized: false }
      }
    },
    // Strategy 4: Unencrypted as last resort (only if specifically enabled)
    {
      name: "Unencrypted fallback",
      options: {
        host: EMAIL_HOST || 'smtp.gmail.com',
        port: 25,
        secure: false,
        auth: EMAIL_USER ? { user: EMAIL_USER, pass: EMAIL_PASSWORD } : undefined,
        connectionTimeout: connectionTimeout
      },
      onlyIf: process.env.ALLOW_UNENCRYPTED_EMAIL === 'true'
    }
  ];

  let connected = false;

  for (const strategy of strategies) {
    // Skip strategies that have conditions
    if (strategy.onlyIf === false) {
      continue;
    }

    try {
      if (process.env.LOG_EMAIL_DEBUG === 'true') {
        console.log(`[MAIL INIT] Trying email strategy: ${strategy.name}`);
      }
      const tempTransporter = nodemailer.createTransport(strategy.options, { from: EMAIL_FROM });
      
      // Set timeout to avoid hanging on verify
      const verifyPromise = tempTransporter.verify();
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Connection timeout')), 10000)
      );
      
      await Promise.race([verifyPromise, timeoutPromise]);
      
      // If we get here, connection was successful
      if (process.env.LOG_EMAIL_DEBUG === 'true') {
        console.log(`[MAIL INIT] Email strategy successful: ${strategy.name}`);
      }
      transporter = tempTransporter;
      connected = true;
      break;
    } catch (err) {
      if (process.env.LOG_EMAIL_DEBUG === 'true') {
        console.warn(`[MAIL INIT] Email strategy failed (${strategy.name}):`, err && err.message ? err.message : err);
      }
    }
  }

  if (!connected) {
    console.error('All email sending strategies failed. Email functionality will not work.');
    console.error('Possible solutions:');
    console.error('1. Check if outbound connections to ports 25, 465, and 587 are allowed by your firewall');
    console.error('2. Verify that your Gmail credentials are correct and allow less secure app access');
    console.error('3. Consider using an alternative mail provider like SendGrid, Mailgun, or Brevo');
  }
})();

/**
 * Generates a company email signature with logo, address, and contact information
 * Uses the company details from the database
 * @returns {string} HTML signature to append to all emails
 */
async function getCompanySignature() {
  // Get company details from database
  const { getCompanyDetails } = require('./logoHelper');
  const company = await getCompanyDetails();
  
  // Using the public URL where the logo will be accessible from the server
  const serverUrl = process.env.SERVER_URL || 'http://localhost:5000';
  const logoUrl = `${serverUrl.replace(/\/$/, '')}/api/company-config/logo`;
  
  // Create website URL from email domain
  const emailDomain = (company.email && company.email.includes('@')) ? company.email.split('@')[1] : '';
  const websiteUrl = (process.env.CLIENT_URL || process.env.APP_URL || '').replace(/^https?:\/\//, '').replace(/\/$/, '') || (emailDomain ? `www.${emailDomain}` : '');
  
  // Brand colors from the logo
  const brandBlue = '#0070D0';
  const brandAccent = '#FF6A6A';
  
  // Format phone for href
  const phoneFormatted = company.phone_number ? company.phone_number.replace(/\s+/g, '') : '';
  
  return `
    <div style="margin-top: 30px; padding-top: 20px; border-top: 2px solid ${brandBlue};">
      <table cellpadding="0" cellspacing="0" style="width: 100%; max-width: 600px;">
        <tr>
          <td style="padding: 15px 0;">
            <img src="${logoUrl}" alt="${company.company_name}" style="max-height: 60px; max-width: 180px;">
          </td>
        </tr>
        <tr>
          <td style="padding: 5px 0; color: #444; font-family: Arial, sans-serif; font-size: 13px; line-height: 20px;">
            <p style="margin: 0;">
              <strong style="color: ${brandBlue};">${company.company_name}</strong><br>
              ${company.address}<br>
              ${company.phone_number ? `<a href="tel:${phoneFormatted}" style="color: ${brandBlue}; text-decoration: none;">${company.phone_number}</a>` : ''}
              ${company.phone_number && company.email ? ' | ' : ''}
              ${company.email ? `<a href="mailto:${company.email}" style="color: ${brandBlue}; text-decoration: none;">${company.email}</a>` : ''}<br>
              ${websiteUrl ? `<a href="https://${websiteUrl}" style="color: ${brandBlue}; text-decoration: none;">${websiteUrl}</a>` : ''}
            </p>
          </td>
        </tr>
        <tr>
          <td style="padding: 15px 0 5px 0; color: #777; font-family: Arial, sans-serif; font-size: 11px;">
            <p style="margin: 0;">
              This email is confidential and intended solely for the use of the individual to whom it is addressed. 
              If you have received this email in error, please notify the sender immediately.
            </p>
          </td>
        </tr>
      </table>
    </div>
  `;
}

/**
 * Send a mail using the configured transporter.
 * Options: { to, subject, text, html, from, cc, bcc, attachments }
 * attachments: [{ filename, content (Buffer|string), path, contentType }]
 */
async function sendMail(options = {}) {
  const {
    to,
    subject,
    text,
    html,
    from,
    cc,
    bcc,
    attachments = []
  } = options;

  if (!to) throw new Error('sendMail: `to` is required');
  if (!subject) throw new Error('sendMail: `subject` is required');
  
  // Get company details for email
  const { getCompanyDetails } = require('./logoHelper');
  const company = await getCompanyDetails();
  
  // Add company signature to HTML emails
  let htmlContent = html;
  if (htmlContent) {
    // Get company signature
    const signature = await getCompanySignature();
    // Determine inline logo availability
    const logoFilesForHtml = await getLogoFiles();
    const hasInlineLogo = logoFilesForHtml?.svg && fs.existsSync(logoFilesForHtml.svg);
    const inlineLogoHtml = hasInlineLogo
      ? `<img src="cid:company-logo" alt="${company.company_name}" style="max-width: 180px; height: auto;">`
      : '';
    
    // Wrap content in a container and append signature
    htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${subject}</title>
      </head>
      <body style="font-family: Arial, sans-serif; color: #333333; line-height: 1.6; background-color: #f8f8f8; margin: 0; padding: 0;">
        <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; padding: 20px; border-radius: 5px; box-shadow: 0 2px 5px rgba(0,0,0,0.1);">
          <div style="text-align: center; margin-bottom: 20px;">${inlineLogoHtml}</div>
          <div style="padding: 10px 0 20px 0; border-bottom: 1px solid #eeeeee;">
            ${htmlContent}
          </div>
          ${signature}
        </div>
      </body>
      </html>
    `;
  }

  // Add company logo as an inline attachment for better email client compatibility
  const logoFiles = await getLogoFiles();
  let logoAttachment = null;
  if (logoFiles?.buffer) {
    logoAttachment = {
      filename: 'company-logo',
      content: logoFiles.buffer,
      cid: 'company-logo',
      contentDisposition: 'inline',
      contentType: logoFiles.mime || 'image/svg+xml'
    };
  } else if (logoFiles?.path && fs.existsSync(logoFiles.path)) {
    logoAttachment = {
      filename: 'company-logo.svg',
      path: logoFiles.path,
      cid: 'company-logo',
      contentDisposition: 'inline',
      contentType: logoFiles.mime || 'image/svg+xml'
    };
  }

  // Create final mail options with attachments
  // Use a safe From: address aligned with authenticated account to avoid SPF/DMARC rejections
  const fromAddress = (() => {
    const preferred = (from || EMAIL_FROM || EMAIL_USER || '').trim();
    const authUser = (EMAIL_USER || '').trim();
    // If preferred is empty, use authUser
    if (!preferred) return authUser;
    // If preferred domain differs from authUser domain (common with Gmail), prefer authUser
    try {
      const pd = preferred.split('@')[1];
      const ad = authUser.split('@')[1];
      if (pd && ad && pd.toLowerCase() !== ad.toLowerCase()) return authUser || preferred;
    } catch {}
    return preferred;
  })();

  const mailOptions = {
    from: `${company.company_name} <${fromAddress}>`,
    to,
  replyTo: company.email || fromAddress,
  envelope: { from: EMAIL_USER || fromAddress, to },
    subject,
    text,
    html: htmlContent,
    cc,
    bcc,
  attachments: logoAttachment ? [...attachments, logoAttachment] : attachments
  };

  try {
    if (process.env.LOG_EMAIL_DEBUG === 'true') {
      console.log('[MAIL DEBUG] Sending email:', {
        to: mailOptions.to,
        subject: mailOptions.subject,
        attachments: (mailOptions.attachments || []).map(a => a.filename || a.path || a.cid)
      });
    }
    const info = await transporter.sendMail(mailOptions);
    if (process.env.LOG_EMAIL_DEBUG === 'true') {
      console.log('[MAIL DEBUG] Sent:', {
        messageId: info && info.messageId,
        accepted: info && info.accepted,
        rejected: info && info.rejected,
        response: info && info.response
      });
    }
    return info;
  } catch (err) {
    // bubble up error but include some context
    const e = new Error(`Failed to send email: ${err && err.message ? err.message : err}`);
    e.original = err;
    throw e;
  }
}

/**
 * Send an email using a simple template function.
 * templateFn should return an object: { subject, html, text }
 */
async function sendTemplateEmail({ to, templateFn, templateData = {}, from, cc, bcc, attachments }) {
  if (typeof templateFn !== 'function') throw new Error('templateFn must be a function');
  const template = await templateFn(templateData);
  if (!template || (!template.subject)) throw new Error('templateFn must return an object with at least a `subject`');

  return sendMail({
    to,
    subject: template.subject,
    html: template.html,
    text: template.text,
    from,
    cc,
    bcc,
    attachments
  });
}

module.exports = {
  transporter,
  sendMail,
  sendTemplateEmail
};
