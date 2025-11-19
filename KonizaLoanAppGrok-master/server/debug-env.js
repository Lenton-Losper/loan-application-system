#!/usr/bin/env node
/**
 * Debug script to show environment variables available on Railway
 * Run this script on Railway to see what DB variables are available
 */

console.log('🔍 Environment Variables Debug');
console.log('==============================');

// Check Railway detection
const isOnRailway = !!(process.env.RAILWAY_STATIC_URL || process.env.RAILWAY_PROJECT_ID || process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY);
console.log(`📍 Railway detected: ${isOnRailway ? 'YES' : 'NO'}`);
console.log(`📍 NODE_ENV: ${process.env.NODE_ENV || 'undefined'}`);

if (isOnRailway) {
  console.log('\n🚂 Railway Environment Variables:');
  const railwayVars = Object.keys(process.env)
    .filter(key => key.includes('RAILWAY'))
    .sort();
  railwayVars.forEach(key => {
    console.log(`   ${key}: ${process.env[key]}`);
  });
}

console.log('\n🗄️ Database-related Environment Variables:');
const dbVars = Object.keys(process.env)
  .filter(key => 
    key.includes('DATABASE') || 
    key.includes('POSTGRES') || 
    key.startsWith('PG') || 
    key.includes('DB_')
  )
  .sort();

if (dbVars.length > 0) {
  dbVars.forEach(key => {
    const value = process.env[key];
    // Mask sensitive values like passwords
    const maskedValue = key.toLowerCase().includes('password') || key.toLowerCase().includes('pass')
      ? (value ? `${value.substring(0, 4)}***` : 'undefined')
      : value;
    console.log(`   ${key}: ${maskedValue}`);
  });
} else {
  console.log('   ❌ No database environment variables found');
}

console.log('\n📧 Email-related Environment Variables:');
const emailVars = Object.keys(process.env)
  .filter(key => key.includes('EMAIL') || key.includes('SMTP'))
  .sort();

if (emailVars.length > 0) {
  emailVars.forEach(key => {
    const value = process.env[key];
    // Mask sensitive values like passwords
    const maskedValue = key.toLowerCase().includes('password') || key.toLowerCase().includes('pass')
      ? (value ? `${value.substring(0, 4)}***` : 'undefined')
      : value;
    console.log(`   ${key}: ${maskedValue}`);
  });
} else {
  console.log('   ❌ No email environment variables found');
}

console.log('\n💡 Recommendations:');
if (isOnRailway) {
  if (dbVars.filter(k => k.startsWith('PG')).length === 0) {
    console.log('   🔗 Link a PostgreSQL service to your Railway app');
    console.log('   📖 See: https://docs.railway.app/reference/services');
  }
  if (!process.env.DATABASE_URL && !process.env.PGHOST) {
    console.log('   ⚠️  No DATABASE_URL or PGHOST found - database connection will fail');
  }
} else {
  console.log('   🏠 This appears to be a local development environment');
  console.log('   📁 Make sure you have a .env file with your local database credentials');
}

console.log('\n✅ Debug complete');