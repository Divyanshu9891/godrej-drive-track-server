const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { ROLES } = require('../constants');

const auth = require('../controllers/authController');
const users = require('../controllers/userController');
const vehicles = require('../controllers/vehicleController');
const orders = require('../controllers/orderController');
const plans = require('../controllers/planController');
const repl = require('../controllers/replacementController');
const tracking = require('../controllers/trackingController');
const feedback = require('../controllers/feedbackController');
const driver = require('../controllers/driverController');
const dashboard = require('../controllers/dashboardController');

const { SUPER_ADMIN, ADMIN, DRIVER } = ROLES;
const staff = [protect, authorize(SUPER_ADMIN, ADMIN)];
const superOnly = [protect, authorize(SUPER_ADMIN)];
const driverOnly = [protect, authorize(DRIVER)];
const limiter = (max) => rateLimit({ windowMs: 15 * 60 * 1000, max, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many requests, try later' } });
const driverFiles = upload.fields([{ name: 'profilePhoto', maxCount: 1 }, { name: 'idProofFile', maxCount: 1 }]);

router.get('/health', (req, res) => res.json({ success: true, app: 'Godrej Drive Track', time: new Date() }));

// ---------- AUTH (all roles) ----------
router.post('/auth/otp/request', limiter(10), body('identifier').notEmpty().withMessage('email or phone required'), validate, auth.requestOtp);
router.post('/auth/otp/verify', limiter(20), body('identifier').notEmpty(), body('otp').isLength({ min: 6, max: 6 }).withMessage('6 digit OTP required'), validate, auth.verifyOtp);
router.post('/auth/google', limiter(30), body('idToken').notEmpty(), validate, auth.googleLogin);
router.get('/auth/me', protect, auth.me);
router.put('/auth/profile', protect, upload.fields([{ name: 'profilePhoto', maxCount: 1 }]), auth.updateMe); // Admin / Super Admin / Driver: edit own profile

// ---------- SUPER ADMIN: manage admins ----------
router.route('/admins').all(...superOnly, users.setRole(ADMIN)).post(upload.none(), users.create).get(users.list);
router.route('/admins/:id').all(...superOnly, users.setRole(ADMIN)).get(users.getOne).put(upload.none(), users.update).delete(users.remove);

// ---------- DRIVERS (admin + super admin CRUD) ----------
router.route('/drivers').all(...staff, users.setRole(DRIVER)).post(driverFiles, users.create).get(users.list);
router.get('/drivers/:id/id-proof', ...staff, users.idProof);
router.route('/drivers/:id').all(...staff, users.setRole(DRIVER)).get(users.getOne).put(driverFiles, users.update).delete(users.remove);

// ---------- VEHICLES (delete: super admin only) ----------
router.route('/vehicles').all(...staff).post(vehicles.create).get(vehicles.list);
router.route('/vehicles/:id').get(...staff, vehicles.getOne).put(...staff, vehicles.update).delete(...superOnly, vehicles.remove);

// ---------- ORDERS (delete: super admin only) ----------
router.get('/orders/delivered', ...staff, orders.delivered);
router.route('/orders').all(...staff).post(orders.create).get(orders.list);
router.get('/orders/:id/qr', ...staff, orders.qr);
router.patch('/orders/:id/status', ...staff, orders.updateStatus);
router.route('/orders/:id').get(...staff, orders.getOne).put(...staff, orders.update).delete(...superOnly, orders.remove);

// ---------- DELIVERY PLANS ----------
router.get('/plans/form-options', ...staff, plans.formOptions);
router.route('/plans').all(...staff).post(plans.create).get(plans.list);
router.patch('/plans/:id/cancel', ...staff, plans.cancel);
router.route('/plans/:id').get(...staff, plans.getOne).put(...staff, plans.update).delete(...staff, plans.remove);

// ---------- REPLACEMENT PICKUPS ----------
router.get('/replacements/my', ...driverOnly, repl.myPickups);
router.patch('/replacements/:id/picked', ...driverOnly, repl.driverMarkPicked);
router.route('/replacements').all(...staff).post(repl.create).get(repl.list);
router.route('/replacements/:id').get(...staff, repl.getOne).put(...staff, repl.update).delete(...staff, repl.remove);

// ---------- LIVE TRACKING ----------
router.get('/tracking/live', ...staff, tracking.live);
router.get('/tracking/vehicle/:vehicleNumber', ...staff, tracking.byVehicle);
router.get('/tracking/driver/:id', ...staff, tracking.byDriver);
router.get('/tracking/driver/:id/history', ...staff, tracking.history);
router.post('/tracking/location', ...driverOnly, tracking.postLocation);
router.get('/track/:trackId', tracking.publicTrack); // public customer tracking by Track ID

// ---------- FEEDBACK (QR flow is public) ----------
router.get('/feedback', ...staff, feedback.list);
router.get('/feedback/:token', feedback.getForm);
router.post('/feedback/:token', limiter(20), upload.fields([{ name: 'photos', maxCount: 3 }]), feedback.submit);

// ---------- DRIVER APP ----------
router.get('/driver/me', ...driverOnly, driver.getMe);
router.put('/driver/profile', ...driverOnly, upload.fields([{ name: 'profilePhoto', maxCount: 1 }]), driver.updateProfile);
router.patch('/driver/duty', ...driverOnly, driver.setDuty);
router.patch('/driver/location-permission', ...driverOnly, driver.setLocationPermission);
router.get('/driver/plans', ...driverOnly, driver.myPlans);
router.get('/driver/orders', ...driverOnly, driver.myOrders);
router.get('/driver/orders/:id', ...driverOnly, driver.myOrder);
router.patch('/driver/orders/:id/status', ...driverOnly, driver.updateOrderStatus);

// ---------- DASHBOARD ----------
router.get('/dashboard', ...staff, dashboard.overview);
router.get('/dashboard/vehicle/:vehicleNumber', ...staff, dashboard.vehicleReport);

module.exports = router;
