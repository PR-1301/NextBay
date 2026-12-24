/**
 * Last-resort error handler. Client mistakes (4xx) keep their message; server failures (5xx)
 * return a generic message so database errors, paths and stack text never reach the browser.
 * An error may set `expose = true` when its message was written for the user.
 */
export function errorHandler(err, req, res, _next) {
  const code = Number(err.status);
  const status = code >= 400 && code < 600 ? code : 500;
  // A client mistake is one short line: the error object can carry the request body, passwords included.
  if (status >= 500) console.error("[server] Error:", err);
  else console.warn(`[server] ${status} ${req.method} ${req.path}: ${err.type || err.message}`);
  res.status(status).json({
    error: status >= 500 && !err.expose ? "Something went wrong on our side. Please try again." : err.message,
  });
}
