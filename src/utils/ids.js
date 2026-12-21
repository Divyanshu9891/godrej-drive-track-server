const crypto = require('crypto');
const pad = (n) => String(n).padStart(2, '0');
const stamp = () => { const d = new Date(); return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`; };
const rand = (n) => crypto.randomBytes(n).toString('hex').toUpperCase().slice(0, n);
exports.generateTrackId = () => `GDT-${stamp()}-${rand(6)}`;
exports.generatePlanNumber = () => `PLAN-${stamp()}-${rand(4)}`;
exports.generateToken = () => crypto.randomBytes(20).toString('hex');
