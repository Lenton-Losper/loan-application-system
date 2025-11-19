#!/usr/bin/env node
/**
 * Script to find all hardcoded localhost URLs in React components
 * and show what needs to be replaced
 */

const fs = require('fs');
const path = require('path');

const clientSrcPath = path.join(__dirname, '..', 'client', 'src');

function findHardcodedUrls(dir, results = []) {
  const items = fs.readdirSync(dir);
  
  for (const item of items) {
    const fullPath = path.join(dir, item);
    const stat = fs.statSync(fullPath);
    
    if (stat.isDirectory()) {
      findHardcodedUrls(fullPath, results);
    } else if (item.endsWith('.js') || item.endsWith('.jsx') || item.endsWith('.ts') || item.endsWith('.tsx')) {
      const content = fs.readFileSync(fullPath, 'utf8');
      const lines = content.split('\n');
      
      lines.forEach((line, index) => {
        if (line.includes('localhost:5000') || line.includes('localhost:3000') || line.includes('http://localhost')) {
          results.push({
            file: path.relative(process.cwd(), fullPath),
            line: index + 1,
            content: line.trim()
          });
        }
      });
    }
  }
  
  return results;
}

console.log('🔍 Searching for hardcoded localhost URLs...\n');

try {
  const hardcodedUrls = findHardcodedUrls(clientSrcPath);
  
  if (hardcodedUrls.length === 0) {
    console.log('✅ No hardcoded localhost URLs found!');
  } else {
    console.log(`❌ Found ${hardcodedUrls.length} hardcoded URLs that need to be fixed:\n`);
    
    hardcodedUrls.forEach(({ file, line, content }) => {
      console.log(`📁 ${file}:${line}`);
      console.log(`   ${content}`);
      console.log(`   Should use: import { apiUrl } from '../config/api'; then apiUrl('/api/...')`);
      console.log('');
    });
    
    console.log('🔧 Fix these by replacing hardcoded URLs with apiUrl() calls');
    console.log('💡 Then set REACT_APP_API_BASE_URL in Railway for production');
  }
} catch (error) {
  console.error('Error scanning files:', error.message);
}