


/**
 * Capture and log an error (message + stack) to stdout for LogPilot --run mode.
 * @param {Error} error - The error object to log
 * @param {string} [level] - Optional error level (Error, Critical, Exception, Fail)
 */
function capture(error, level = 'Error') {
  if (!error || !error.stack) return;
  if (error._logpilotCaptured) return; // Prevent duplicate capture
  error._logpilotCaptured = true;      // Mark as captured
  const msg = `${level}: ${error.message}\n${error.stack}\n`;
  console.error(msg);
  // Optionally, emit an event or callback here
}

module.exports = { capture };
