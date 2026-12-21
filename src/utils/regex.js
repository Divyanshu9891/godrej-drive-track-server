exports.escape = (s = '') => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
