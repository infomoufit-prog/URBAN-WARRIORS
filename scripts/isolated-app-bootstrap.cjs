const assert = require('node:assert/strict');

// Synthetic browser fixtures install their own session and render path. Disable
// only the production boot tail; preserve the real navigation and lazy Assist.
// Fail loudly if the startup contract changes instead of waiting for qaReady.
const bootstrap = `const bootStarted=performance.now();
boot().finally(()=>{
  recordMaintenanceDuration('kx:boot',bootStarted);
  // Let the first interactive surface paint before warming Assist.
  requestAnimationFrame(()=>requestAnimationFrame(()=>{void loadUsageHelp();}));
});`;

function isolateAppBootstrap(source, { exposeNavigation = true } = {}) {
  const trimmed = source.trimEnd();
  assert.ok(trimmed.endsWith(bootstrap), 'Browser fixture: app.js production bootstrap changed; update the isolated entry contract');
  const prefix = trimmed.slice(0, -bootstrap.length);
  return prefix + 'void loadUsageHelp();\n' + (exposeNavigation ? 'export {navFor,mobileNavFor,bindShellNavigation};\n' : '');
}

module.exports = { isolateAppBootstrap };
