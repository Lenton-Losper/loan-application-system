/**
 * Test script for email templates
 * Run with: node test-emails.js
 */

// Load environment variables
require('dotenv').config();

// Import dependencies
const { sendMail } = require('./utils/mailer');
const { 
  welcomeTemplate, 
  loanStatusChangeTemplate, 
  paymentReminderTemplate, 
  accountNotificationTemplate 
} = require('./utils/emailTemplates');

// Test email address (replace with your test email)
const TEST_EMAIL = process.env.TEST_EMAIL || 'ndakevakn@gmail.com';

async function sendTestEmails() {
  console.log('Sending test emails to:', TEST_EMAIL);
  
  try {
    // Test 1: Welcome Email
    console.log('Sending welcome email...');
    const welcomeEmail = await welcomeTemplate({
      name: 'John Doe',
      email: TEST_EMAIL,
      username: 'john.doe@example.com',
      loginUrl: 'https://koniza-financial.com/login',
      password: 'Temp1234!'
    });
    
    await sendMail({
      to: TEST_EMAIL,
      subject: welcomeEmail.subject,
      html: welcomeEmail.html,
      text: welcomeEmail.text
    });
    
    // Test 2: Loan Status Change Email
    console.log('Sending loan status change email...');
    const statusChangeEmail = await loanStatusChangeTemplate({
      name: 'John Doe',
      email: TEST_EMAIL,
      loanId: 12345,
      loanReference: 'KFS-012345',
      oldStatus: 'Pending',
      newStatus: 'Approved',
      note: 'Congratulations! Your loan has been approved and funds will be disbursed within 24 hours.'
    });
    
    await sendMail({
      to: TEST_EMAIL,
      subject: statusChangeEmail.subject,
      html: statusChangeEmail.html,
      text: statusChangeEmail.text
    });
    
    // Test 3: Payment Due Reminder
    console.log('Sending payment reminder email...');
    const reminderEmail = await paymentReminderTemplate({
      name: 'John Doe',
      email: TEST_EMAIL,
      loanId: 12345,
      loanReference: 'KFS-012345',
      dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days from now
      amountDue: 5000.00,
      isOverdue: false
    });
    
    await sendMail({
      to: TEST_EMAIL,
      subject: reminderEmail.subject,
      html: reminderEmail.html,
      text: reminderEmail.text
    });
    
    // Test 4: Overdue Payment Notice
    console.log('Sending overdue payment email...');
    const overdueEmail = await paymentReminderTemplate({
      name: 'John Doe',
      email: TEST_EMAIL,
      loanId: 12345,
      loanReference: 'KFS-012345',
      dueDate: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000), // 10 days ago
      amountDue: 5000.00,
      overdueInterest: 250.00,
      isOverdue: true
    });
    
    await sendMail({
      to: TEST_EMAIL,
      subject: overdueEmail.subject,
      html: overdueEmail.html,
      text: overdueEmail.text
    });
    
    // Test 5: Password Reset Email
    console.log('Sending password reset email...');
    const resetEmail = await accountNotificationTemplate({
      name: 'John Doe',
      email: TEST_EMAIL,
      action: 'password_reset',
      resetLink: 'https://koniza-financial.com/reset-password?token=abc123'
    });
    
    await sendMail({
      to: TEST_EMAIL,
      subject: resetEmail.subject,
      html: resetEmail.html,
      text: resetEmail.text
    });
    
    // Test 6: Account Creation Email
    console.log('Sending account creation email...');
    const accountEmail = await accountNotificationTemplate({
      name: 'John Doe',
      email: TEST_EMAIL,
      action: 'account_created',
      username: 'john.doe@example.com',
      password: 'Temp1234!',
      additionalInfo: 'You have been registered as a Client Administrator at Koniza Financial Services.'
    });
    
    await sendMail({
      to: TEST_EMAIL,
      subject: accountEmail.subject,
      html: accountEmail.html,
      text: accountEmail.text
    });
    
    // Test 7: Client Registration Email with Random Password
    console.log('Sending client registration email with generated password...');
    
    // Generate a password exactly like we do in the client registration route
    const randomPassword = Math.random().toString(36).slice(-6) + 
                         Math.random().toString(36).slice(-6).toUpperCase() + 
                         Math.floor(Math.random() * 10) + 
                         "!";
                         
    const clientRegEmail = await accountNotificationTemplate({
      name: 'New Client',
      email: TEST_EMAIL,
      action: 'account_created',
      // Don't need username since we're using email as the login credential
      password: randomPassword, // Send the plain text password in the email
      additionalInfo: 'Welcome to Koniza Financial Services! Your account has been created as part of the client registration process. Please log in with your email address and the password above, then change your password immediately.'
    });
    
    await sendMail({
      to: TEST_EMAIL,
      subject: clientRegEmail.subject,
      html: clientRegEmail.html,
      text: clientRegEmail.text
    });
    
    console.log('All test emails sent successfully!');
  } catch (error) {
    console.error('Error sending test emails:', error);
  }
}

// Execute the test function
sendTestEmails();
