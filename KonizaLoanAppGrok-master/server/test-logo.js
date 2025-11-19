/**
 * Simple test for email logo
 * Run with: node test-logo.js
 */

// Load environment variables
require('dotenv').config();

// Import dependencies
const { sendMail } = require('./utils/mailer');

// Test email address (replace with your own)
const TEST_EMAIL = process.env.TEST_EMAIL || 'ndakevakn@gmail.com';

async function testLogo() {
  console.log('Sending test email to:', TEST_EMAIL);
  
  try {
    await sendMail({
      to: TEST_EMAIL,
      subject: 'Logo Test - Fixed Email Logo',
      html: `
        <div style="font-family: Arial, sans-serif; line-height: 1.6;">
          <h1>Logo Test Email</h1>
          <p>This is a test email to verify that the logo is displaying correctly.</p>
          <p>If you can see the Koniza Financial Services logo at the top of this email, then our fix worked!</p>
          <p>Time sent: ${new Date().toLocaleString()}</p>
        </div>
      `,
      text: 'Logo Test Email - This is a test email to verify that the logo is displaying correctly.'
    });
    
    console.log('Test email sent successfully!');
  } catch (error) {
    console.error('Error sending test email:', error);
    console.error(error.message);
    if (error.original) console.error('Original error:', error.original.message);
  }
}

// Execute the test function
testLogo();
