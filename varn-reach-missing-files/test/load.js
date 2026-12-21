// Loads the simulation sources (no DOM) into this Node realm for headless tests.
const fs = require('fs'), vm = require('vm'), path = require('path');
module.exports = function load(opts) {
  opts = opts || {};
  const dir = path.join(__dirname, '../src');
  const files = fs.readdirSync(dir).filter(f => /^0\d_.*\.js$/.test(f)).sort();
  let code = files.map(f => `// ---- ${f}\n` + fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  code += `
if (typeof coolBattle === 'undefined') {
  globalThis.coolBattle = function(){}; globalThis.tacSpawnBattalion = function(){}; globalThis.tacWithdrawBattalion = function(){};
  globalThis.tacRemoveBattalion = function(){}; globalThis.tacOrbitalStrike = function(){};
}`;
  vm.runInThisContext(code, { filename: 'sim.js' });
  return files;
};
