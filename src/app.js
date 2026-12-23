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
app.get('/api/maps/tiles/:z/:x/:y.png', async (req, res) => {
  const { z, x, y } = req.params;
  if (!/^\d+$/.test(z) || !/^\d+$/.test(x) || !/^\d+$/.test(y)) {
    return res.status(400).json({ success: false, message: 'Invalid map tile coordinates' });
  }

  const zoom = Number(z);
  const tileX = Number(x);
  const tileY = Number(y);
  const tilesAtZoom = 2 ** zoom;
  if (zoom > 22 || tileX >= tilesAtZoom || tileY >= tilesAtZoom) {
    return res.status(400).json({ success: false, message: 'Map tile coordinates are out of range' });
  }

  const tileUrlTemplate = process.env.MAP_TILE_URL;
  const apiKey = process.env.MAP_API_KEY;
  if (!tileUrlTemplate || !apiKey || !/\{(?:MAP_API_KEY|key)\}/.test(tileUrlTemplate)) {
    return res.status(503).json({
      success: false,
      message: 'Map tiles are not configured. Set MAP_TILE_URL with a key placeholder and MAP_API_KEY.',
    });
  }

  const tileUrl = tileUrlTemplate
    .replace(/\{z\}/g, z)
    .replace(/\{x\}/g, x)
    .replace(/\{y\}/g, y)
    .replace(/\{MAP_API_KEY\}/g, encodeURIComponent(apiKey))
    .replace(/\{key\}/g, encodeURIComponent(apiKey));

  const headers = { 'User-Agent': 'Godrej-Drive-Track/1.0' };
  if (process.env.FRONTEND_URL) {
    try {
      const frontendUrl = new URL(process.env.FRONTEND_URL);
      headers.Origin = frontendUrl.origin;
      headers.Referer = `${frontendUrl.origin}/`;
    } catch {
      return res.status(500).json({
        success: false,
        message: 'FRONTEND_URL must be a valid absolute URL to configure map provider origin restrictions.',
      });
    }
  }

  try {
    const response = await fetch(tileUrl, {
      headers,
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) {
      const message = response.status === 401
        ? 'Geoapify rejected MAP_API_KEY. Verify the Geoapify key in the server environment.'
        : response.status === 403
          ? 'Geoapify denied this request. Check the key origin restrictions and project quota.'
          : `Geoapify tile request failed with status ${response.status}.`;
      return res.status(502).type('text/plain').send(message);
    }

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.startsWith('image/')) {
      return res.status(502).type('text/plain').send('Map tile provider returned a non-image response.');
    }

    res.set('Cache-Control', 'public, max-age=86400');
    res.set('Content-Type', contentType);
    return res.status(200).send(Buffer.from(await response.arrayBuffer()));
  } catch {
    return res.status(502).json({ success: false, message: 'Unable to load map tile' });
  }
});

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
