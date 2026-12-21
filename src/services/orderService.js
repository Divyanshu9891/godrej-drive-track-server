const Order = require('../models/Order');
const DeliveryPlan = require('../models/DeliveryPlan');
const Vehicle = require('../models/Vehicle');
const ApiError = require('../utils/ApiError');
const { ORDER_STATUS, PLAN_STATUS, VEHICLE_STATUS } = require('../constants');

// Keep plan + vehicle status in sync with the orders inside the plan
const syncPlan = async (planId) => {
  if (!planId) return;
  const plan = await DeliveryPlan.findById(planId);
  if (!plan || plan.status === PLAN_STATUS.CANCELLED) return;
  const orders = await Order.find({ plan: planId }).select('status');
  const closed = (s) => [ORDER_STATUS.DELIVERED, ORDER_STATUS.CANCELLED].includes(s);
  if (orders.length && orders.every((o) => closed(o.status))) {
    plan.status = PLAN_STATUS.COMPLETED;
    await Vehicle.findByIdAndUpdate(plan.vehicle, { status: VEHICLE_STATUS.AVAILABLE });
  } else if (orders.some((o) => o.status === ORDER_STATUS.ON_THE_WAY || o.status === ORDER_STATUS.DELIVERED)) {
    plan.status = PLAN_STATUS.IN_PROGRESS;
    await Vehicle.findByIdAndUpdate(plan.vehicle, { status: VEHICLE_STATUS.ON_TRIP });
  }
  await plan.save();
};

exports.syncPlan = syncPlan;

exports.changeStatus = async (order, status, actor, { note, cancelReason } = {}, io) => {
  if (!Object.values(ORDER_STATUS).includes(status)) throw new ApiError(400, `Status must be one of: ${Object.values(ORDER_STATUS).join(', ')}`);
  if (order.status === ORDER_STATUS.DELIVERED) throw new ApiError(400, 'A delivered order cannot be changed');
  if (status === ORDER_STATUS.CANCELLED && !(cancelReason || note)) throw new ApiError(400, 'cancelReason is required to cancel an order');

  order.status = status;
  order.statusHistory.push({ status, note: note || cancelReason, by: actor._id });
  if (status === ORDER_STATUS.DELIVERED) { order.deliveredAt = new Date(); order.deliveredBy = actor._id; }
  if (status === ORDER_STATUS.CANCELLED) order.cancelReason = cancelReason || note;
  await order.save();
  await syncPlan(order.plan);

  io?.to('admins').emit('order:status', { orderId: order._id, orderNumber: order.orderNumber, trackId: order.trackId, status, driver: order.driver });
  return order;
};
