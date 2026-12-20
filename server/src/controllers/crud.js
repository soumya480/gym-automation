const { asyncHandler, HttpError, escapeRegex, str } = require('../utils/helpers');

/**
 * Generic CRUD controller factory used for simple resources (plans, equipment, expenses).
 * opts: { searchFields, populate, sort, scope(req) -> extra filter, prepare(req, body) -> body }
 */
module.exports = (Model, opts = {}) => {
  const { searchFields = [], populate, sort = { createdAt: -1 }, scope, prepare } = opts;

  return {
    list: asyncHandler(async (req, res) => {
      const q = {};
      Object.entries(req.query).forEach(([k, v]) => {
        if (typeof v === 'string' && v !== '' && k !== 'q' && Model.schema.path(k)) q[k] = v;
      });
      const s = str(req.query.q);
      if (s && searchFields.length) {
        const rx = new RegExp(escapeRegex(s), 'i');
        q.$or = searchFields.map((f) => ({ [f]: rx }));
      }
      if (scope) Object.assign(q, scope(req));
      let cur = Model.find(q).sort(sort).limit(500);
      if (populate) cur = cur.populate(populate);
      res.json(await cur);
    }),

    create: asyncHandler(async (req, res) => {
      const body = { ...req.body };
      delete body._id;
      const doc = await Model.create(prepare ? prepare(req, body) : body);
      res.status(201).json(doc);
    }),

    update: asyncHandler(async (req, res) => {
      const doc = await Model.findById(req.params.id);
      if (!doc) throw new HttpError(404, 'Record not found');
      const body = { ...req.body };
      delete body._id;
      doc.set(body);
      await doc.save();
      res.json(doc);
    }),

    remove: asyncHandler(async (req, res) => {
      const doc = await Model.findByIdAndDelete(req.params.id);
      if (!doc) throw new HttpError(404, 'Record not found');
      res.json({ message: 'Deleted' });
    }),
  };
};
