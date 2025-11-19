Usage
-----

This folder contains reusable mail helpers.

Examples:

1) Send a simple mail:

const { sendMail } = require('./utils/mailer');

await sendMail({ to: 'user@example.com', subject: 'Hello', text: 'Hi' });

2) Send using a template:

const { sendTemplateEmail } = require('./utils/mailer');
const { loanStatusChangeTemplate } = require('./utils/emailTemplates');

await sendTemplateEmail({ to: 'client@example.com', templateFn: loanStatusChangeTemplate, templateData: { name: 'Jane', loanId: 123, oldStatus: 'Pending', newStatus: 'Approved' } });

Notes:
- Configure SMTP settings via environment variables in `.env`:
  EMAIL_HOST, EMAIL_PORT, EMAIL_SECURE, EMAIL_USER, EMAIL_PASSWORD, EMAIL_FROM, EMAIL_DEBUG
- For production consider using a transactional email provider (SendGrid, Mailgun) and secure secrets.
