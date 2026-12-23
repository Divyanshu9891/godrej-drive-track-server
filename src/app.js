const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();
app.set('trust proxy', 1);
const contentSecurityPolicy = helmet.contentSecurityPolicy.getDefaultDirectives();
contentSecurityPolicy['script-src'] = [
  ...contentSecurityPolicy['script-src'],
  'https://accounts.google.com/gsi/client',
];
contentSecurityPolicy['style-src'] = [
  ...contentSecurityPolicy['style-src'],
  'https://accounts.google.com/gsi/style',
];
contentSecurityPolicy['img-src'] = [
  ...contentSecurityPolicy['img-src'],
  'https://*.tile.openstreetmap.org',
];
contentSecurityPolicy['frame-src'] = ["'self'", 'https://accounts.google.com/gsi/'];
contentSecurityPolicy['connect-src'] = [
  "'self'",
  'https://accounts.google.com/gsi/',
  'wss://godrej-drive-track-server.onrender.com',
  'https://godrej-drive-track-server.onrender.com',
];
app.use(helmet({
  contentSecurityPolicy: { directives: contentSecurityPolicy },
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));
const allowedOrigins = process.env.CLIENT_URL
  ? process.env.CLIENT_URL.split(',').map((origin) => origin.trim()).filter(Boolean)
  : true;
app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use((req, res, next) => {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});
app.use(express.urlencoded({ extended: true }));
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

app.get('/healthz', (req, res) => res.status(200).json({ status: 'ok' }));

// Only /uploads/public is exposed. ID proofs live in uploads/private (served only via protected route)
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads', 'public')));

// Serve the built React app
const publicDir = path.join(__dirname, 'public');
app.use(express.static(publicDir));
app.use((req, res, next) => {
  if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
  res.sendFile(path.join(publicDir, 'index.html'));
});

app.use('/api', routes);
app.use(notFound);
app.use(errorHandler);

module.exports = app;
