const DeliveryPlan = require('../models/DeliveryPlan');
const Order = require('../models/Order');
const User = require('../models/User');
const Vehicle = require('../models/Vehicle');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const paginate = require('../utils/paginate');
const audit = require('../utils/audit');
const { ORDER_STATUS, PLAN_STATUS, ROLES, VEHICLE_STATUS } = require('../constants');

const POP = [{ path: 'driver', select: 'name phone alternatePhone isOnDuty' }, { path: 'vehicle', select: 'vehicleNumber type capacityKg' },
  { path: 'orders', select: 'orderNumber freightNumber invoiceNumber customerName customerPhone deliveryAddress status trackId goods' }];

// Dropdown data for the "Create plan" screen
exports.formOptions = asyncHandler(async (req, res) => {
  const [drivers, vehicles, orders] = await Promise.all([
    User.find({ role: ROLES.DRIVER, isActive: true }).select('name phone alternatePhone isOnDuty vehicle').populate('vehicle', 'vehicleNumber'),
    Vehicle.find({ status: { $ne: VEHICLE_STATUS.MAINTENANCE } }).select('vehicleNumber type capacityKg status driver'),
    Order.find({ status: ORDER_STATUS.PENDING, plan: { $exists: false } }).select('orderNumber freightNumber invoiceNumber customerName deliveryAddress city pincode totalWeightKg priority'),
  ]);
  res.json({ success: true, drivers, vehicles, orders });
});

const validateRefs = async ({ driver, vehicle }) => {
  if (!(await User.exists({ _id: driver, role: ROLES.DRIVER, isActive: true }))) throw new ApiError(400, 'Invalid driver');
  const v = await Vehicle.findById(vehicle);
  if (!v) throw new ApiError(400, 'Invalid vehicle');
  if (v.status === VEHICLE_STATUS.MAINTENANCE) throw new ApiError(400, 'Vehicle is under maintenance');
};

const assignOrders = async (plan, orderIds) => {
  const orders = await Order.find({ _id: { $in: orderIds } });
  if (orders.length !== orderIds.length) throw new ApiError(400, 'One or more orders not found');
  const bad = orders.filter((o) => o.status !== ORDER_STATUS.PENDING || (o.plan && String(o.plan) !== String(plan._id)));
  if (bad.length) throw new ApiError(400, `Orders not available for planning: ${bad.map((o) => o.orderNumber).join(', ')}`);
  await Order.updateMany({ _id: { $in: orderIds } }, { plan: plan._id, driver: plan.driver, vehicle: plan.vehicle });
};

exports.create = asyncHandler(async (req, res) => {
  const { name, route, plannedDate, driver, vehicle, orders = [] } = req.body;
  if (!driver || !vehicle || !plannedDate) throw new ApiError(400, 'driver, vehicle and plannedDate are required');
  if (!orders.length) throw new ApiError(400, 'Select at least one order');
  await validateRefs({ driver, vehicle });
  const plan = new DeliveryPlan({ name, route, plannedDate, driver, vehicle, orders, createdBy: req.user._id });
  await assignOrders(plan, orders);
  await plan.save();
  audit(req, 'create_plan', 'DeliveryPlan', plan._id);
  res.status(201).json({ success: true, data: await plan.populate(POP) });
});

exports.list = asyncHandler(async (req, res) => {
  const f = {};
  if (req.query.status) f.status = req.query.status;
  if (req.query.driver) f.driver = req.query.driver;
  if (req.query.date) { const d = new Date(req.query.date); const n = new Date(d); n.setDate(d.getDate() + 1); f.plannedDate = { $gte: d, $lt: n }; }
  res.json(await paginate(DeliveryPlan, f, req, { populate: POP, defaultSort: '-plannedDate' }));
});

exports.getOne = asyncHandler(async (req, res) => {
  const p = await DeliveryPlan.findById(req.params.id).populate(POP);
  if (!p) throw new ApiError(404, 'Plan not found');
  res.json({ success: true, data: p });
});

// Update details / change driver / vehicle / orders (only while plan is not completed)
exports.update = asyncHandler(async (req, res) => {
  const plan = await DeliveryPlan.findById(req.params.id);
  if (!plan) throw new ApiError(404, 'Plan not found');
  if ([PLAN_STATUS.COMPLETED, PLAN_STATUS.CANCELLED].includes(plan.status)) throw new ApiError(400, `Plan is ${plan.status}`);
  const { name, route, plannedDate, driver, vehicle, orders } = req.body;
  if (name !== undefined) plan.name = name;
  if (route) plan.route = route;
  if (plannedDate) plan.plannedDate = plannedDate;
  const structural = driver || vehicle || orders;
  if (structural && plan.status !== PLAN_STATUS.PLANNED) throw new ApiError(400, 'Driver, vehicle and orders can only be changed before the plan starts');
  if (driver || vehicle) { await validateRefs({ driver: driver || plan.driver, vehicle: vehicle || plan.vehicle }); plan.driver = driver || plan.driver; plan.vehicle = vehicle || plan.vehicle; }
  if (orders) {
    const removed = plan.orders.filter((id) => !orders.includes(String(id)));
    await Order.updateMany({ _id: { $in: removed }, status: ORDER_STATUS.PENDING }, { $unset: { plan: 1, driver: 1, vehicle: 1 } });
    plan.orders = orders;
  }
  if (structural) await assignOrders(plan, plan.orders.map(String));
  await plan.save();
  audit(req, 'update_plan', 'DeliveryPlan', plan._id);
  res.json({ success: true, data: await plan.populate(POP) });
});

exports.cancel = asyncHandler(async (req, res) => {
  const plan = await DeliveryPlan.findById(req.params.id);
  if (!plan) throw new ApiError(404, 'Plan not found');
  await Order.updateMany({ plan: plan._id, status: ORDER_STATUS.PENDING }, { $unset: { plan: 1, driver: 1, vehicle: 1 } });
  plan.status = PLAN_STATUS.CANCELLED;
  await plan.save();
  audit(req, 'cancel_plan', 'DeliveryPlan', plan._id);
  res.json({ success: true, data: plan });
});

exports.remove = asyncHandler(async (req, res) => {
  const plan = await DeliveryPlan.findById(req.params.id);
  if (!plan) throw new ApiError(404, 'Plan not found');
  await Order.updateMany({ plan: plan._id, status: ORDER_STATUS.PENDING }, { $unset: { plan: 1, driver: 1, vehicle: 1 } });
  await plan.deleteOne();
  audit(req, 'delete_plan', 'DeliveryPlan', plan._id);
  res.json({ success: true, message: 'Deleted' });
});
