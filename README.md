# Godrej Drive Track – Backend (Node.js · Express · MongoDB · MVC)

Logistics platform with live driver tracking, delivery planning, QR-based customer feedback and role dashboards.

## Run
```bash
cp .env.example .env        # fill values
npm install
npm run seed:superadmin     # creates the first Super Admin (email/phone from .env)
npm run dev                 # http://localhost:5000/api/health
```
Login: `POST /api/auth/otp/request` → `POST /api/auth/otp/verify` (or `POST /api/auth/google`). Use the returned JWT as `Authorization: Bearer <token>`.
In dev (no SMTP configured) the OTP is printed in the server console.

## Structure (MVC)
```
src/models        User, Vehicle, Order, DeliveryPlan, Feedback, ReplacementPickup, LocationLog, Otp, AuditLog
src/controllers   auth, user(admin+driver mgmt), vehicle, order, plan, driver(app), tracking, feedback, replacement, dashboard
src/routes        index.js (all routes + role guards)
src/middleware    auth(JWT+roles), upload(multer), validate, error
src/services      orderService (status rules, plan sync), locationService
src/sockets       tracking.js (Socket.IO live location)
```

## Roles & access
| Role | Access |
|---|---|
| super_admin | Everything: create/update/delete Admins, Drivers, Vehicles, Orders, Plans; dashboard + audit log + low-rated feedback |
| admin | Create/update Drivers (CRUD), Vehicles, Orders, Plans, Replacements; live tracking; dashboard. Cannot delete vehicles/orders, cannot manage admins |
| driver | Own profile, active/offline toggle, location permission, assigned plan/orders, status updates, replacement pickups |

Users are pre-registered (Super Admin → Admins, Admin → Drivers); Google/OTP login only works for registered accounts.

## Main endpoints
**Auth**: `POST /api/auth/otp/request {identifier, role?}` · `POST /api/auth/otp/verify {identifier, otp}` · `POST /api/auth/google {idToken}` · `GET /api/auth/me` · `PUT /api/auth/profile` (multipart; edit own profile - all roles)

**Admins (super)**: `/api/admins` CRUD  
**Drivers**: `/api/drivers` CRUD (multipart: name, phone, alternatePhone, email, idProofType, idProofNumber, licenseNumber, profilePhoto, idProofFile) · `GET /api/drivers/:id/id-proof`  
**Vehicles**: `/api/vehicles` CRUD (`driver` field assigns the agent)  
**Orders**: `/api/orders` CRUD · `GET /api/orders/delivered` · `PATCH /api/orders/:id/status` · `GET /api/orders/:id/qr`  
 body: `orderNumber, freightNumber, invoiceNumber?, customerName, customerPhone, deliveryAddress, goods[], deliveryLocation{lat,lng}`; each order gets a unique **trackId**  
**Plans**: `GET /api/plans/form-options` (dropdowns: drivers, vehicles, pending orders) · `/api/plans` CRUD · `PATCH /api/plans/:id/cancel`  
**Replacement pickup**: `/api/replacements` CRUD · driver: `GET /api/replacements/my`, `PATCH /api/replacements/:id/picked`  
**Live tracking**: `GET /api/tracking/live` · `/tracking/driver/:id` · `/tracking/vehicle/:vehicleNumber` · `/tracking/driver/:id/history` · public `GET /api/track/:trackId`  
**Driver app**: `GET /api/driver/me` · `PUT /api/driver/profile` · `PATCH /api/driver/duty {isOnDuty}` · `PATCH /api/driver/location-permission {granted}` · `GET /api/driver/plans` · `GET /api/driver/orders` · `PATCH /api/driver/orders/:id/status {status: pending|on_the_way|cancelled|delivered, cancelReason?}`  
 → when status = `delivered` the response contains `qrCode` (data URL) + `feedbackUrl` to show on the driver's screen.  
**Feedback (public, via QR)**: `GET /api/feedback/:token` · `POST /api/feedback/:token` (multipart: rating 1-5, message, photos[≤3]) · admin list `GET /api/feedback`  
**Dashboard**: `GET /api/dashboard?days=7` · `GET /api/dashboard/vehicle/:vehicleNumber`

## One backend for Web, Android and iOS
* Login (OTP) is identical for all clients. `POST /api/auth/google` verifies the Google ID token against **every** ID listed in `GOOGLE_CLIENT_IDS` (web client ID is required; iOS/Android IDs optional).
* Website: Google button with the Web client ID. Android/iOS apps: `GoogleSignin.configure({ webClientId })` - the token is issued for the Web client ID, so one entry covers all three.
* In development the 401 message shows the token's audience, so a wrong client ID is easy to spot (hidden when `NODE_ENV=production`).
* CORS: list the website origins in `CLIENT_URL` (comma separated). Native apps send no Origin header and are not affected. Use HTTPS in production (Android release builds and iOS ATS block plain http).

## Live tracking (Socket.IO)
```js
// Driver app (after login & permission granted & marked active)
const socket = io(API_URL, { auth: { token } });
navigator.geolocation.watchPosition(p => socket.emit('location:update',
  { lat: p.coords.latitude, lng: p.coords.longitude, speed: p.coords.speed, heading: p.coords.heading, accuracy: p.coords.accuracy }));

// Admin / Super Admin map (Google Maps JS API or Leaflet/Mapbox)
const socket = io(API_URL, { auth: { token } });
const { data } = await api.get('/tracking/live');          // initial markers
socket.on('location:changed', p => marker[p.driverId].setPosition({ lat: p.lat, lng: p.lng }));
```
The backend only stores/streams coordinates, so any map provider works (Google Maps API key goes in the frontend).
For native mobile apps, run the location tracker in a foreground service and POST to `/api/tracking/location` as fallback.

## Extra features included
Audit log · account enumeration-safe OTP with attempts limit · rate limiting · private ID-proof storage · route history replay (30 days) · public customer tracking by Track ID · plan/vehicle auto status sync · per-vehicle report · low-rating alerts for Super Admin.

## Production notes
Use HTTPS, a strong `JWT_SECRET`, a real SMTP/SMS provider (`npm i twilio` for SMS), and object storage (S3) instead of local `uploads/` if you run multiple servers.




<!-- # Godrej Drive Track – Backend (Node.js · Express · MongoDB · MVC)

Logistics platform with live driver tracking, delivery planning, QR-based customer feedback and role dashboards.

## Run
```bash
cp .env.example .env        # fill values
npm install
npm run seed:superadmin     # creates the first Super Admin (email/phone from .env)
npm run dev                 # http://localhost:5000/api/health
```
Login: `POST /api/auth/otp/request` → `POST /api/auth/otp/verify` (or `POST /api/auth/google`). Use the returned JWT as `Authorization: Bearer <token>`.
In dev (no SMTP configured) the OTP is printed in the server console.

## Structure (MVC)
```
src/models        User, Vehicle, Order, DeliveryPlan, Feedback, ReplacementPickup, LocationLog, Otp, AuditLog
src/controllers   auth, user(admin+driver mgmt), vehicle, order, plan, driver(app), tracking, feedback, replacement, dashboard
src/routes        index.js (all routes + role guards)
src/middleware    auth(JWT+roles), upload(multer), validate, error
src/services      orderService (status rules, plan sync), locationService
src/sockets       tracking.js (Socket.IO live location)
```

## Roles & access
| Role | Access |
|---|---|
| super_admin | Everything: create/update/delete Admins, Drivers, Vehicles, Orders, Plans; dashboard + audit log + low-rated feedback |
| admin | Create/update Drivers (CRUD), Vehicles, Orders, Plans, Replacements; live tracking; dashboard. Cannot delete vehicles/orders, cannot manage admins |
| driver | Own profile, active/offline toggle, location permission, assigned plan/orders, status updates, replacement pickups |

Users are pre-registered (Super Admin → Admins, Admin → Drivers); Google/OTP login only works for registered accounts.

## Main endpoints
**Auth**: `POST /api/auth/otp/request {identifier, role?}` · `POST /api/auth/otp/verify {identifier, otp}` · `POST /api/auth/google {idToken}` · `GET /api/auth/me` · `PUT /api/auth/profile` (multipart; edit own profile - all roles)

**Admins (super)**: `/api/admins` CRUD  
**Drivers**: `/api/drivers` CRUD (multipart: name, phone, alternatePhone, email, idProofType, idProofNumber, licenseNumber, profilePhoto, idProofFile) · `GET /api/drivers/:id/id-proof`  
**Vehicles**: `/api/vehicles` CRUD (`driver` field assigns the agent)  
**Orders**: `/api/orders` CRUD · `GET /api/orders/delivered` · `PATCH /api/orders/:id/status` · `GET /api/orders/:id/qr`  
 body: `orderNumber, freightNumber, invoiceNumber?, customerName, customerPhone, deliveryAddress, goods[], deliveryLocation{lat,lng}`; each order gets a unique **trackId**  
**Plans**: `GET /api/plans/form-options` (dropdowns: drivers, vehicles, pending orders) · `/api/plans` CRUD · `PATCH /api/plans/:id/cancel`  
**Replacement pickup**: `/api/replacements` CRUD · driver: `GET /api/replacements/my`, `PATCH /api/replacements/:id/picked`  
**Live tracking**: `GET /api/tracking/live` · `/tracking/driver/:id` · `/tracking/vehicle/:vehicleNumber` · `/tracking/driver/:id/history` · public `GET /api/track/:trackId`  
**Driver app**: `GET /api/driver/me` · `PUT /api/driver/profile` · `PATCH /api/driver/duty {isOnDuty}` · `PATCH /api/driver/location-permission {granted}` · `GET /api/driver/plans` · `GET /api/driver/orders` · `PATCH /api/driver/orders/:id/status {status: pending|on_the_way|cancelled|delivered, cancelReason?}`  
 → when status = `delivered` the response contains `qrCode` (data URL) + `feedbackUrl` to show on the driver's screen.  
**Feedback (public, via QR)**: `GET /api/feedback/:token` · `POST /api/feedback/:token` (multipart: rating 1-5, message, photos[≤3]) · admin list `GET /api/feedback`  
**Dashboard**: `GET /api/dashboard?days=7` · `GET /api/dashboard/vehicle/:vehicleNumber`

## Live tracking (Socket.IO)
```js
// Driver app (after login & permission granted & marked active)
const socket = io(API_URL, { auth: { token } });
navigator.geolocation.watchPosition(p => socket.emit('location:update',
  { lat: p.coords.latitude, lng: p.coords.longitude, speed: p.coords.speed, heading: p.coords.heading, accuracy: p.coords.accuracy }));

// Admin / Super Admin map (Google Maps JS API or Leaflet/Mapbox)
const socket = io(API_URL, { auth: { token } });
const { data } = await api.get('/tracking/live');          // initial markers
socket.on('location:changed', p => marker[p.driverId].setPosition({ lat: p.lat, lng: p.lng }));
```
The backend only stores/streams coordinates, so any map provider works (Google Maps API key goes in the frontend).
For native mobile apps, run the location tracker in a foreground service and POST to `/api/tracking/location` as fallback.

## Extra features included
Audit log · account enumeration-safe OTP with attempts limit · rate limiting · private ID-proof storage · route history replay (30 days) · public customer tracking by Track ID · plan/vehicle auto status sync · per-vehicle report · low-rating alerts for Super Admin.

## Production notes
Use HTTPS, a strong `JWT_SECRET`, a real SMTP/SMS provider (`npm i twilio` for SMS), and object storage (S3) instead of local `uploads/` if you run multiple servers.

## Map tiles
Leaflet requests Geoapify raster tiles through the server-side `/api/maps/tiles/:z/:x/:y.png` proxy. Create a Geoapify project and set `MAP_API_KEY` in the server environment. Keep the key out of frontend code. The free plan has a daily quota; display Geoapify and OpenStreetMap attribution on the map.

```env
MAP_TILE_URL=https://maps.geoapify.com/v1/tile/osm-carto/{z}/{x}/{y}.png?apiKey={MAP_API_KEY}
MAP_API_KEY=your-geoapify-api-key
FRONTEND_URL=https://your-frontend-domain.com
```
# godrej-drive-track-server -->
