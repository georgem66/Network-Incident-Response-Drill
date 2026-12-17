// Joi validation helper for body, query and params.

function formatErrors(error) {
  return error.details.map((detail) => ({
    field: detail.path.join('.'),
    message: detail.message,
  }));
}

function validateRequest(schemas) {
  return (req, res, next) => {
    for (const source of ['params', 'query', 'body']) {
      const schema = schemas[source];
      if (!schema) continue;
      const { error, value } = schema.validate(req[source] || {}, {
        abortEarly: false,
        stripUnknown: true,
        convert: true,
      });
      if (error) {
        return res.status(400).json({
          success: false,
          message: 'Validation error',
          errors: formatErrors(error),
        });
      }
      if (source === 'query') {
        // Express 5 makes req.query a getter; assign on a plain copy for Express 4.
        req.validatedQuery = value;
      } else {
        req[source] = value;
      }
    }
    return next();
  };
}

module.exports = {
  validateRequest,
  formatErrors,
};
