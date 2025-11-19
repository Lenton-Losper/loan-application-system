/**
 * Beautiful email templates with dynamic subjects based on notification type.
 * Each template is an async function that returns { subject, html, text }
 */

// Import company details helper
const { getCompanyDetails } = require('./logoHelper');

// Resolve application base URL from environment with sane fallbacks
function getAppBaseUrl() {
  // Prefer explicitly configured client URL, then app URL, then server URL; finally default to localhost:3000
  const raw = process.env.CLIENT_URL || process.env.APP_URL || process.env.SERVER_URL || 'http://localhost:3000';
  // Trim whitespace and trailing slashes
  const trimmed = String(raw).trim().replace(/\/$/, '');
  return trimmed;
}

// Convert HTML to plain text for email clients that don't support HTML
function plainText(str) {
  return (str || '')
    .replace(/<[^>]*>?/gm, '')
    .replace(/\n\s+/g, '\n')
    .replace(/\n{3,}/g, '\n\n');
}

// Common styling variables
const styles = {
  primaryColor: '#0070D0',
  accentColor: '#FF6A6A',
  bgLight: '#f8f8f8',
  bgDark: '#333333',
  fontFamily: 'Arial, Helvetica, sans-serif',
  buttonBg: '#0070D0',
  buttonText: '#ffffff',
  containerBg: '#ffffff',
  textPrimary: '#333333',
  textSecondary: '#666666',
  borderColor: '#dddddd',
  successColor: '#28a745',
  warningColor: '#ffc107',
  dangerColor: '#dc3545'
};

/**
 * Welcome template for new user accounts
 */
async function welcomeTemplate({ name, email, username, loginUrl, password }) {
  // Get company details
  const company = await getCompanyDetails();
  
  // Determine application base URL
  const baseUrl = getAppBaseUrl();
  // Use provided loginUrl or construct from base
  const actualLoginUrl = loginUrl || `${baseUrl}/login`;
  
  // Dynamic subject based on whether it's client or staff
  const userType = username && typeof username === 'string' && username.includes('@') ? 'Client' : 'Staff';
  const subject = `Welcome to ${company.company_name} - Your ${userType} Account Details`;
  
  const html = `
    <div style="background-color: ${styles.bgLight}; padding: 20px 0;">
      <div style="max-width: 600px; margin: 0 auto; background-color: ${styles.containerBg}; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
        <!-- Header with colored band -->
        <div style="background-color: ${styles.primaryColor}; padding: 30px 20px; text-align: center;">
          <h1 style="color: white; margin: 0; font-family: ${styles.fontFamily}; font-size: 24px;">Welcome to ${company.company_name}</h1>
        </div>
        
        <!-- Main content -->
        <div style="padding: 30px; font-family: ${styles.fontFamily};">
          <p style="font-size: 16px; line-height: 1.5; color: ${styles.textPrimary};">
            Hello ${name || 'there'},
          </p>
          
          <p style="font-size: 16px; line-height: 1.5; color: ${styles.textPrimary};">
            Your ${company.company_name} account has been created. Here are your account details:
          </p>
          
          <div style="background-color: #f5f7f9; border-left: 4px solid ${styles.primaryColor}; padding: 15px; margin: 20px 0;">
            <p style="margin: 0 0 10px 0; font-weight: bold;">Account Information:</p>
            <p style="margin: 0 0 5px 0;"><strong>Email Address:</strong> ${email || 'N/A'}</p>
            <p style="margin: 0 0 5px 0;"><strong>Username:</strong> ${username || email || 'N/A'}</p>
            ${password ? `<p style="margin: 0; font-weight: bold; color: ${styles.dangerColor};"><strong>Temporary Password:</strong> ${password}</p>` : ''}
          </div>
          
          <p style="font-size: 16px; line-height: 1.5; color: ${styles.textPrimary};">
            Please click the button below to access your account:
          </p>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="${actualLoginUrl}" style="background-color: ${styles.buttonBg}; color: ${styles.buttonText}; text-decoration: none; padding: 12px 30px; border-radius: 4px; font-weight: bold; display: inline-block; text-align: center;">
              Access Your Account
            </a>
          </div>
          
          <p style="font-size: 16px; line-height: 1.5; color: ${styles.textPrimary};">
            For security reasons, you will be prompted to change your password upon first login.
          </p>
          
          <p style="font-size: 16px; line-height: 1.5; color: ${styles.textPrimary};">
            If you have any questions or need assistance, please contact our support team at 
            <a href="mailto:${company.email}" style="color: ${styles.primaryColor}; text-decoration: none;">${company.email}</a> 
            or call us at ${company.phone_number}.
          </p>
          
          <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid ${styles.borderColor};">
            <p style="font-size: 14px; color: ${styles.textSecondary};">
              Thank you for choosing ${company.company_name}.
            </p>
          </div>
        </div>
      </div>
      
      <!-- Small print at bottom -->
      <div style="max-width: 600px; margin: 0 auto; padding: 20px 0; text-align: center; font-family: ${styles.fontFamily}; font-size: 12px; color: ${styles.textSecondary};">
        <p style="margin: 0 0 10px 0;">
          This is an automated email, please do not reply directly to this message.
        </p>
        <p style="margin: 0;">
          © ${new Date().getFullYear()} ${company.company_name}. All rights reserved.
        </p>
      </div>
    </div>
  `;
  
  return { subject, html, text: plainText(html) };
}

/**
 * Loan status change notification
 */
async function loanStatusChangeTemplate({ name, email, loanId, loanReference, oldStatus, newStatus, note }) {
  // Get company details
  const company = await getCompanyDetails();
  
  // Determine application base URL
  const baseUrl = getAppBaseUrl();
  
  // Dynamic subject based on status change
  let subject = '';
  let statusColor = styles.primaryColor;
  
  // Set subject and color based on the new status
  switch(newStatus.toLowerCase()) {
    case 'approved':
      subject = `Congratulations! Your ${company.company_name} Loan #${loanReference || loanId} Has Been Approved`;
      statusColor = styles.successColor;
      break;
    case 'rejected':
      subject = `Important Update: Your ${company.company_name} Loan Application #${loanReference || loanId} Status`;
      statusColor = styles.dangerColor;
      break;
    case 'pending':
      subject = `Your ${company.company_name} Loan #${loanReference || loanId} is Pending Review`;
      statusColor = styles.warningColor;
      break;
    case 'outstanding':
      subject = `Action Required: Your ${company.company_name} Loan #${loanReference || loanId} Payment Status`;
      statusColor = styles.dangerColor;
      break;
    case 'paid off':
      subject = `Congratulations! Your ${company.company_name} Loan #${loanReference || loanId} is Fully Paid`;
      statusColor = styles.successColor;
      break;
    default:
      subject = `${company.company_name} Loan #${loanReference || loanId} Status Updated to ${newStatus}`;
      statusColor = styles.primaryColor;
  }
  
  // Generate a human-friendly reference if not provided
  const displayReference = loanReference || `KFS-${loanId.toString().padStart(6, '0')}`;
  
  const html = `
    <div style="background-color: ${styles.bgLight}; padding: 20px 0;">
      <div style="max-width: 600px; margin: 0 auto; background-color: ${styles.containerBg}; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
        <!-- Header with colored band -->
        <div style="background-color: ${statusColor}; padding: 30px 20px; text-align: center;">
          <h1 style="color: white; margin: 0; font-family: ${styles.fontFamily}; font-size: 24px;">Loan Status Update</h1>
        </div>
        
        <!-- Main content -->
        <div style="padding: 30px; font-family: ${styles.fontFamily};">
          <p style="font-size: 16px; line-height: 1.5; color: ${styles.textPrimary};">
            Hello ${name || 'Client'},
          </p>
          
          <p style="font-size: 16px; line-height: 1.5; color: ${styles.textPrimary};">
            We're writing to inform you that your loan status has been updated.
          </p>

          ${note ? `
          <div style="margin: 20px 0; padding: 15px; background-color: #fff8e1; border-radius: 4px; border-left: 4px solid #ffd54f;">
            <p style="margin: 0 0 5px 0; font-weight: bold;">Note from ${company.company_name}:</p>
            <p style="margin: 0; color: ${styles.textPrimary};">${note}</p>
          </div>
          ` : ''}
          
          <div style="background-color: #f5f7f9; border-left: 4px solid ${statusColor}; padding: 15px; margin: 20px 0;">
            <p style="margin: 0 0 10px 0; font-weight: bold;">Loan Details:</p>
            <p style="margin: 0 0 5px 0;"><strong>Loan Reference:</strong> ${displayReference}</p>
            <p style="margin: 0 0 5px 0;"><strong>Previous Status:</strong> ${oldStatus}</p>
            <p style="margin: 0; font-weight: bold;"><strong>New Status:</strong> <span style="color: ${statusColor};">${newStatus}</span></p>
          </div>
          
          <p style="font-size: 16px; line-height: 1.5; color: ${styles.textPrimary};">
            You can view the complete details of your loan by logging into your account.
          </p>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="${baseUrl}/login" style="background-color: ${styles.buttonBg}; color: ${styles.buttonText}; text-decoration: none; padding: 12px 30px; border-radius: 4px; font-weight: bold; display: inline-block; text-align: center;">
              View Loan Details
            </a>
          </div>
          
          <p style="font-size: 16px; line-height: 1.5; color: ${styles.textPrimary};">
            If you have any questions about your loan, please contact our customer service team at
            <a href="mailto:${company.email}" style="color: ${styles.primaryColor}; text-decoration: none;">${company.email}</a> 
            or call us at ${company.phone_number}.
          </p>
        </div>
      </div>
      
      <!-- Small print at bottom -->
      <div style="max-width: 600px; margin: 0 auto; padding: 20px 0; text-align: center; font-family: ${styles.fontFamily}; font-size: 12px; color: ${styles.textSecondary};">
        <p style="margin: 0 0 10px 0;">
          This is an automated email, please do not reply directly to this message.
        </p>
        <p style="margin: 0;">© ${new Date().getFullYear()} ${company.company_name}. All rights reserved.</p>
      </div>
    </div>
  `;
  
  return { subject, html, text: plainText(html) };
}

/**
 * Payment due/overdue notification
 */
async function paymentReminderTemplate({ 
  name, 
  email, 
  loanId, 
  loanReference,
  dueDate, 
  amountDue, 
  overdueInterest = 0, 
  isOverdue = false 
}) {
  // Get company details
  const company = await getCompanyDetails();
  
  // Determine application base URL
  const baseUrl = getAppBaseUrl();
  // Dynamic subject based on whether payment is overdue or upcoming
  const subject = isOverdue 
    ? `URGENT: Your ${company.company_name} Loan Payment is Overdue` 
    : `Reminder: Upcoming ${company.company_name} Loan Payment Due on ${new Date(dueDate).toLocaleDateString()}`;
  
  // Color scheme based on status
  const statusColor = isOverdue ? styles.dangerColor : styles.warningColor;
  
  // Generate a human-friendly reference if not provided
  const displayReference = loanReference || `KFS-${loanId.toString().padStart(6, '0')}`;
  
  // Format due date
  const formattedDueDate = new Date(dueDate).toLocaleDateString('en-NA', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
  
  // Format currency with thousands separators
  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-NA', { 
      style: 'currency', 
      currency: 'NAD',
      minimumFractionDigits: 2
    }).format(amount);
  };
  
  const totalAmount = Number(amountDue) + Number(overdueInterest);
  
  const html = `
    <div style="background-color: ${styles.bgLight}; padding: 20px 0;">
      <div style="max-width: 600px; margin: 0 auto; background-color: ${styles.containerBg}; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
        <!-- Header with colored band -->
        <div style="background-color: ${statusColor}; padding: 30px 20px; text-align: center;">
          <h1 style="color: white; margin: 0; font-family: ${styles.fontFamily}; font-size: 24px;">
            ${isOverdue ? 'Payment Overdue Notice' : 'Payment Reminder'}
          </h1>
        </div>
        
        <!-- Main content -->
        <div style="padding: 30px; font-family: ${styles.fontFamily};">
          <p style="font-size: 16px; line-height: 1.5; color: ${styles.textPrimary};">
            Dear ${name || 'Valued Client'},
          </p>
          
          <p style="font-size: 16px; line-height: 1.5; color: ${styles.textPrimary};">
            ${isOverdue 
              ? 'Our records indicate that your loan payment is currently <strong>overdue</strong>.' 
              : 'This is a friendly reminder that your loan payment is due soon.'}
            Please find the details below:
          </p>
          
          <div style="background-color: #f5f7f9; border-left: 4px solid ${statusColor}; padding: 15px; margin: 20px 0;">
            <p style="margin: 0 0 10px 0; font-weight: bold;">Payment Details:</p>
            <p style="margin: 0 0 5px 0;"><strong>Loan Reference:</strong> ${displayReference}</p>
            <p style="margin: 0 0 5px 0;"><strong>Due Date:</strong> ${formattedDueDate}</p>
            <p style="margin: 0 0 5px 0;"><strong>Regular Payment Amount:</strong> ${formatCurrency(amountDue)}</p>
            ${overdueInterest > 0 ? `<p style="margin: 0 0 5px 0;"><strong>Late Payment Interest:</strong> ${formatCurrency(overdueInterest)}</p>` : ''}
            <p style="margin: 0; font-weight: bold;"><strong>Total Amount Due:</strong> ${formatCurrency(totalAmount)}</p>
          </div>
          
          ${isOverdue ? `
          <div style="margin: 20px 0; padding: 15px; background-color: #ffeaea; border-radius: 4px;">
            <p style="margin: 0; color: ${styles.dangerColor}; font-weight: bold;">
              Important: To avoid additional penalty charges and potential legal action, please settle your payment as soon as possible.
            </p>
          </div>
          ` : ''}
          
          <p style="font-size: 16px; line-height: 1.5; color: ${styles.textPrimary};">
            You can make your payment through one of our convenient payment methods:
          </p>
          
          <ul style="font-size: 16px; line-height: 1.5; color: ${styles.textPrimary}; padding-left: 20px;">
            <li style="margin-bottom: 8px;">Online banking transfer to our account</li>
            <li style="margin-bottom: 8px;">In-person at any ${company.company_name} branch</li>
            <li style="margin-bottom: 8px;">Mobile payment through our app</li>
          </ul>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="${baseUrl}/login" style="background-color: ${styles.buttonBg}; color: ${styles.buttonText}; text-decoration: none; padding: 12px 30px; border-radius: 4px; font-weight: bold; display: inline-block; text-align: center;">
              Make Payment Online
            </a>
          </div>
          
          <p style="font-size: 16px; line-height: 1.5; color: ${styles.textPrimary};">
            If you have already made this payment, please disregard this notice and accept our thanks.
          </p>
          
          <p style="font-size: 16px; line-height: 1.5; color: ${styles.textPrimary};">
            Should you have any questions or need assistance with your payment, please contact our customer support team at
            <a href="mailto:${company.email}" style="color: ${styles.primaryColor}; text-decoration: none;">${company.email}</a> 
            or call us at ${company.phone_number}.
          </p>
        </div>
      </div>
      
      <!-- Small print at bottom -->
      <div style="max-width: 600px; margin: 0 auto; padding: 20px 0; text-align: center; font-family: ${styles.fontFamily}; font-size: 12px; color: ${styles.textSecondary};">
        <p style="margin: 0 0 10px 0;">
          This is an automated email, please do not reply directly to this message.
        </p>
        <p style="margin: 0;">© ${new Date().getFullYear()} ${company.company_name}. All rights reserved.</p>
      </div>
    </div>
  `;
  
  return { subject, html, text: plainText(html) };
}

/**
 * Password reset/account notification template
 */
async function accountNotificationTemplate({ 
  name, 
  email, 
  action, 
  username = null,
  password = null, 
  resetLink = null,
  additionalInfo = null,
  mustChangePassword = true 
}) {
  // Get company details
  const company = await getCompanyDetails();
  // Dynamic subject based on action
  let subject = '';
  let actionColor = styles.primaryColor;
  
  switch(action.toLowerCase()) {
    case 'password_reset':
      subject = `Password Reset Request - ${company.company_name}`;
      actionColor = styles.warningColor;
      break;
    case 'password_changed':
      subject = `Your Password Has Been Changed - ${company.company_name}`;
      actionColor = styles.successColor;
      break;
    case 'account_created':
      subject = `Welcome to ${company.company_name} - Your Account Details`;
      actionColor = styles.primaryColor;
      break;
    case 'account_activated':
      subject = `Your ${company.company_name} Account Has Been Activated`;
      actionColor = styles.successColor;
      break;
    case 'account_deactivated':
      subject = `Your ${company.company_name} Account Has Been Deactivated`;
      actionColor = styles.dangerColor;
      break;
    default:
      subject = `Important Account Notification - ${company.company_name}`;
      actionColor = styles.primaryColor;
  }
  
  // Set appropriate heading and message based on action type
  let heading = '';
  let message = '';
  let actionButton = null;
  
  // Determine application base URL
  const baseUrl = getAppBaseUrl();
  const loginUrl = `${baseUrl}/login`;
  const resetPasswordUrl = `${baseUrl}/reset-password`;

  switch(action.toLowerCase()) {
    case 'password_reset':
      heading = 'Password Reset Request';
      message = `We received a request to reset the password for your ${company.company_name} account. 
                If you didn't make this request, you can safely ignore this email.`;
      actionButton = {
        text: 'Reset Your Password',
        link: resetLink || resetPasswordUrl
      };
      break;
    case 'password_changed':
      heading = 'Password Changed Successfully';
      message = `Your ${company.company_name} account password has been successfully changed. 
                If you did not make this change, please contact our support team immediately.`;
      break;
    case 'account_created':
      heading = 'Your New Account';
      message = `Your ${company.company_name} account has been successfully created. 
                You can now access our financial services platform using the credentials below.`;
      actionButton = {
        text: 'Access Your Account',
        link: loginUrl
      };
      break;
    case 'account_activated':
      heading = 'Account Activated';
      message = `Your ${company.company_name} account has been activated. 
                You now have full access to our platform and services.`;
      actionButton = {
        text: 'Log In Now',
        link: loginUrl
      };
      break;
    case 'account_deactivated':
      heading = 'Account Deactivated';
      message = `Your ${company.company_name} account has been deactivated. 
                If you believe this was done in error, please contact our support team.`;
      break;
    default:
      heading = 'Account Notification';
      message = `This is an important notification regarding your ${company.company_name} account.`;
  }
  
  const html = `
    <div style="background-color: ${styles.bgLight}; padding: 20px 0;">
      <div style="max-width: 600px; margin: 0 auto; background-color: ${styles.containerBg}; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
        <!-- Header with colored band -->
        <div style="background-color: ${actionColor}; padding: 30px 20px; text-align: center;">
          <h1 style="color: white; margin: 0; font-family: ${styles.fontFamily}; font-size: 24px;">${heading}</h1>
        </div>
        
        <!-- Main content -->
        <div style="padding: 30px; font-family: ${styles.fontFamily};">
          <p style="font-size: 16px; line-height: 1.5; color: ${styles.textPrimary};">
            Hello ${name || email || 'there'},
          </p>
          
          <p style="font-size: 16px; line-height: 1.5; color: ${styles.textPrimary};">
            ${message}
          </p>
          
          ${username || password ? `
          <div style="background-color: #f5f7f9; border-left: 4px solid ${actionColor}; padding: 15px; margin: 20px 0;">
            <p style="margin: 0 0 10px 0; font-weight: bold;">Account Information:</p>
            <p style="margin: 0 0 5px 0;"><strong>Email Address:</strong> ${email || 'N/A'}</p>
            ${username ? `<p style="margin: 0 0 5px 0;"><strong>Username:</strong> ${username}</p>` : ''}
            ${password ? `
              <p style="margin: 0; font-weight: bold; color: ${styles.dangerColor};">
                <strong>Temporary Password:</strong> ${password}
              </p>
              ${mustChangePassword ? `
              <p style="margin: 5px 0 0 0; font-style: italic; color: ${styles.dangerColor};">
                You will be required to change this password when you first log in.
              </p>
              ` : ''}
            ` : ''}
          </div>
          ` : ''}
          
          ${additionalInfo ? `
          <div style="margin: 20px 0; padding: 15px; background-color: #e8f4fd; border-radius: 4px;">
            <p style="margin: 0 0 5px 0; font-weight: bold;">Additional Information:</p>
            <p style="margin: 0; color: ${styles.textPrimary};">${additionalInfo}</p>
          </div>
          ` : ''}
          
          ${actionButton ? `
          <div style="text-align: center; margin: 30px 0;">
            <a href="${actionButton.link}" style="background-color: ${styles.buttonBg}; color: ${styles.buttonText}; text-decoration: none; padding: 12px 30px; border-radius: 4px; font-weight: bold; display: inline-block; text-align: center;">
              ${actionButton.text}
            </a>
          </div>
          ` : ''}
          
          <p style="font-size: 16px; line-height: 1.5; color: ${styles.textPrimary};">
            If you have any questions or need assistance, please contact our support team at
            <a href="mailto:${company.email}" style="color: ${styles.primaryColor}; text-decoration: none;">${company.email}</a> 
            or call us at ${company.phone_number}.
          </p>
        </div>
      </div>
      
      <!-- Small print at bottom -->
      <div style="max-width: 600px; margin: 0 auto; padding: 20px 0; text-align: center; font-family: ${styles.fontFamily}; font-size: 12px; color: ${styles.textSecondary};">
        <p style="margin: 0 0 10px 0;">
          This is an automated email, please do not reply directly to this message.
        </p>
        <p style="margin: 0;">
          © ${new Date().getFullYear()} ${company.company_name}. All rights reserved.
        </p>
      </div>
    </div>
  `;
  
  return { subject, html, text: plainText(html) };
}

module.exports = {
  welcomeTemplate,
  loanStatusChangeTemplate,
  paymentReminderTemplate,
  accountNotificationTemplate,
  twoFATemplate: async function twoFATemplate({ name, email, code }) {
    const company = await getCompanyDetails();
    const subject = `${company.company_name} verification code: ${code}`;
    const html = `
      <div style="background-color: ${styles.bgLight}; padding: 20px 0;">
        <div style="max-width: 600px; margin: 0 auto; background-color: ${styles.containerBg}; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
          <div style="background-color: ${styles.primaryColor}; padding: 24px 20px; text-align: center;">
            <h1 style="color: #fff; margin: 0; font-family: ${styles.fontFamily}; font-size: 22px;">Your verification code</h1>
          </div>
          <div style="padding: 28px; font-family: ${styles.fontFamily}; color: ${styles.textPrimary};">
            <p>Hello ${name || email || 'there'},</p>
            <p>Use the following code to complete your sign in. This code will expire in <strong>10 minutes</strong>.</p>
            <div style="text-align: center; margin: 24px 0;">
              <div style="display: inline-block; padding: 14px 20px; font-size: 28px; letter-spacing: 6px; font-weight: 700; background: #f5f7f9; border: 1px solid ${styles.borderColor}; border-radius: 6px;">
                ${code}
              </div>
            </div>
            <p>If you did not request this code, you can safely ignore this email.</p>
          </div>
        </div>
        <div style="max-width: 600px; margin: 0 auto; padding: 16px 0; text-align: center; font-family: ${styles.fontFamily}; font-size: 12px; color: ${styles.textSecondary};">
          <p style="margin:0;">© ${new Date().getFullYear()} ${company.company_name}. All rights reserved.</p>
        </div>
      </div>`;
    return { subject, html, text: plainText(html) };
  }
};
