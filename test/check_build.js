// Checks that the built page's script is valid JavaScript (run after python3 build.py).
const fs = require('fs'), path = require('path'), vm = require('vm');
const page = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
const m = page.match(/<script>([\s\S]*)<\/script>/);
if (!m) { console.error('no game script found in docs/index.html'); process.exit(1); }
try { new vm.Script(m[1], { filename: 'docs/index.html' }); }
catch (e) { console.error('the built script does not parse:', e.message); process.exit(1); }
if (!m[1].includes('/*M3LIB-BEGIN*/') || !m[1].includes('/*M3LIB-END*/')) { console.error('the 3D model markers are missing'); process.exit(1); }
console.log('docs/index.html: script ok (' + Math.round(m[1].length / 1024) + ' KB)');
