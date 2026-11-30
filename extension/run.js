import * as gp from './gphotos.js';

// Exposed for driving and exploring from DevTools / CDP while this is a POC.
globalThis.gp = gp;
document.getElementById('status').textContent = 'ready';
