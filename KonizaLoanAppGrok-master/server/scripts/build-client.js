const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

function run(cmd, opts = {}) {
  console.log(`[build-client] ${cmd}`);
  execSync(cmd, { stdio: 'inherit', ...opts });
}

try {
  if (String(process.env.SKIP_CLIENT_BUILD || '').toLowerCase() === 'true') {
    console.log('[build-client] SKIP_CLIENT_BUILD=true, skipping client build');
    process.exit(0);
  }

  const clientDir = path.join(__dirname, '..', '..', 'client');
  if (!fs.existsSync(clientDir)) {
    console.log('[build-client] client directory not found, skipping build');
    process.exit(0);
  }

  const buildDir = path.join(clientDir, 'build');
  const indexHtml = path.join(buildDir, 'index.html');
  if (fs.existsSync(indexHtml)) {
    console.log('[build-client] Existing client build found, skipping rebuild');
    process.exit(0);
  }

  process.chdir(clientDir);

  const isCI = String(process.env.CI || '').toLowerCase() === 'true' ||
               String(process.env.RAILWAY || '').toLowerCase() === 'true' ||
               String(process.env.NIXPACKS || '').toLowerCase() === 'true';

  const nodeModulesPath = path.join(clientDir, 'node_modules');
  const binDir = path.join(nodeModulesPath, '.bin');
  const reactScriptsBin = path.join(
    binDir,
    process.platform === 'win32' ? 'react-scripts.cmd' : 'react-scripts'
  );

  function ensureExecutable(filePath) {
    try {
      if (fs.existsSync(filePath)) {
        if (process.platform !== 'win32') {
          fs.chmodSync(filePath, 0o755);
        }
        return true;
      }
    } catch (e) {
      // ignore
    }
    return false;
  }

  // Decide whether to reinstall client deps
  let needReinstall = false;
  if (!fs.existsSync(nodeModulesPath)) {
    console.log('[build-client] node_modules missing -> will install');
    needReinstall = true;
  } else if (isCI) {
    console.log('[build-client] CI/deploy environment detected -> forcing clean install');
    needReinstall = true;
  } else if (!ensureExecutable(reactScriptsBin)) {
    console.log('[build-client] react-scripts binary missing or not executable -> will reinstall');
    needReinstall = true;
  }

  if (needReinstall) {
    try {
      if (fs.existsSync(nodeModulesPath)) {
        console.log('[build-client] removing existing node_modules');
        // Best-effort removal; ignore errors
        try { run(process.platform === 'win32' ? 'rmdir /s /q node_modules' : 'rm -rf node_modules'); } catch (_) {}
      }
      run('npm ci --no-audit --no-fund');
    } catch (err) {
      console.warn('[build-client] npm ci failed, falling back to npm install');
      run('npm install --no-audit --no-fund');
    }
  } else {
    console.log('[build-client] node_modules present and usable, skipping install');
  }

  // Ensure .bin tools are executable on *nix
  try {
    if (process.platform !== 'win32' && fs.existsSync(binDir)) {
      run('chmod +x node_modules/.bin/*');
    }
  } catch (_) {}

  // Build client (retry once if EACCES)
  try {
    run('npm run build');
  } catch (err) {
    const msg = String(err?.message || err);
    if (/EACCES|Permission denied/.test(msg)) {
      console.warn('[build-client] Build failed due to permissions; fixing .bin perms and retrying once');
      try { if (process.platform !== 'win32') run('chmod +x node_modules/.bin/*'); } catch (_) {}
      run('npm run build');
    } else {
      throw err;
    }
  }

  console.log('[build-client] Client build completed successfully');
} catch (e) {
  console.warn('[build-client] Client build failed:', e.message || e);
  // Do not fail install/start on client build errors in server-only deploys
  process.exit(0);
}
