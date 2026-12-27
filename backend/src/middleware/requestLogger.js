const requestLogger = (req, res, next) => {
  const startedAt = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    console.info(
      `HTTP ${req.method} ${req.path} ${res.statusCode} ${Math.round(durationMs)}ms`
    );
  });
  next();
};

module.exports = requestLogger;
