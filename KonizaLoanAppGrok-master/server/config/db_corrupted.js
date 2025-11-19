const { Pool } =if (isProduction) {
  // Production (Railway) - use your Railway connection string
  console.log('🚀 Using Production Database (Railway - koniza_financial)');
  console.log('🔗 Connection String: postgresql://postgres:***@centerbeam.proxy.rlwy.net:58351/koniza_financial');
  pool = new Pool({
    connectionString: 'postgresql://postgres:BnejSFXprJkugePWCDhrgevvlyAwsxcJ@centerbeam.proxy.rlwy.net:58351/koniza_financial',
    ssl: {
      rejectUnauthorized: false
    }
  });
} else {
  // Development - use local PostgreSQL
  console.log('💻 Using Development Database (Local)');
  console.log(`🔗 Local Config: ${process.env.DB_HOST || 'localhost'}:${process.env.DB_PORT || 5432}/${process.env.DB_NAME || 'koniza_financial'}`);
  pool = new Pool({
    user: process.env.DB_USER || 'postgres',
    host: process.env.DB_HOST || 'localhost',
    database: process.env.DB_NAME || 'koniza_financial',
    password: process.env.DB_PASSWORD || 'K0ndj@B0y',
    port: process.env.DB_PORT || 5432,
  });
}/ Only load .env in development (not on Railway)
const isRailway = !!(process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_STATIC_URL || process.env.RAILWAY_PROJECT_ID);
if (!isRailway) {
  require('dotenv').config();
  console.log('[ENV] Loading local .env file for development');
} else {
  console.log('[ENV] Railway environment detected - using Railway variables');
}

// Determine environment
const isProduction = process.env.NODE_ENV === 'production' || !!process.env.RAILWAY_ENVIRONMENT;

let pool;

if (isProduction) {
  // Production (Railway) - use your Railway connection string
  console.log('� Using Production Database (Railway - koniza_financial)');
  pool = new Pool({
    connectionString: 'postgresql://postgres:BnejSFXprJkugePWCDhrgevvlyAwsxcJ@centerbeam.proxy.rlwy.net:58351/koniza_financial',
    ssl: {
      rejectUnauthorized: false
    }
  });
} else {
  // Development - use local PostgreSQL
  console.log('💻 Using Development Database (Local)');
  pool = new Pool({
    user: process.env.DB_USER || 'postgres',
    host: process.env.DB_HOST || 'localhost',
    database: process.env.DB_NAME || 'koniza_financial',
    password: process.env.DB_PASSWORD || 'K0ndj@B0y',
    port: process.env.DB_PORT || 5432,
  });
}

// Test database connection
pool.query('SELECT NOW()', (err, res) => {
  if (err) {
    console.error('❌ Error connecting to PostgreSQL database:', err);
  } else {
    console.log('✅ Successfully connected to PostgreSQL database');
  }
});

module.exports = pool;