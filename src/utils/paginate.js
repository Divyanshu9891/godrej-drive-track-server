// Generic list helper: pagination + sort + populate
module.exports = async (Model, filter, req, { populate = [], select, defaultSort = '-createdAt' } = {}) => {
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit) || 20, 200);
  const sort = req.query.sort || defaultSort;
  let q = Model.find(filter).sort(sort).skip((page - 1) * limit).limit(limit);
  if (select) q = q.select(select);
  populate.forEach((p) => (q = q.populate(p)));
  const [data, total] = await Promise.all([q, Model.countDocuments(filter)]);
  return { success: true, page, limit, total, pages: Math.ceil(total / limit), data };
};
