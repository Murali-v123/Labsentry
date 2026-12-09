/**
 * Normalizes an equipment ID by trimming whitespace and converting to uppercase.
 * Returns null if the input is not a string.
 *
 * @param {unknown} value
 * @returns {string|null}
 */
function normalizeEquipmentId(value) {
  if (typeof value !== 'string') {
    return null;
  }
  return value.trim().toUpperCase();
}

/**
 * Parses a comma-separated FRONTEND_URL string into an array of clean origin strings.
 *
 * @param {string|undefined} frontendUrl
 * @returns {string[]}
 */
function parseAllowedOrigins(frontendUrl) {
  if (typeof frontendUrl !== 'string') {
    return [];
  }
  return frontendUrl
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

module.exports = {
  normalizeEquipmentId,
  parseAllowedOrigins,
};
