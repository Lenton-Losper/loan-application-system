# Koniza Email Template Test Commands

# 1. Start the server to test email configuration:
cd "c:\Users\kondjeni.ndakeva\Documents\NAMAF Codes\KonizaLoanAppGrok\server"
npm start

# 2. To trigger a test email (overdue loan processing):
# In another terminal or using Postman, send:
# POST http://localhost:5000/api/test-overdue-loans

# 3. Check the server logs for SMTP connection attempts
# The server will now try multiple strategies:
# - Port 465 with SSL
# - Port 587 with TLS
# - Port 587 with STARTTLS
# - Port 25 as a last resort (if allowed)

# All emails will now include:
# - The Koniza logo at the top
# - Professional formatting with your brand colors
# - Company contact information and address
# - Legal disclaimer in the footer
