/**
 * Валидация входных данных по схеме zod.
 * source: 'body' | 'query' | 'params'.
 * Проверенные (и приведённые к нужным типам) данные кладутся в req.valid[source].
 */
export const validate = (schema, source = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    return next(result.error); // обработает errorHandler -> 400
  }
  req.valid = req.valid || {};
  req.valid[source] = result.data;
  return next();
};
