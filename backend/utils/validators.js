const mongoose = require('mongoose');

const EQUIPMENT_ID_REGEX = /^[A-Z0-9][A-Z0-9_-]{2,39}$/;
const HEX_24_REGEX = /^[0-9a-fA-F]{24}$/;
const COMPLAINT_ID_REGEX = /^CMP-\d{4}-\d{4,}$/;

/**
 * Validates that a normalized equipment ID matches the required format.
 *
 * @param {unknown} id
 * @returns {boolean}
 */
function isValidEquipmentId(id) {
  return typeof id === 'string' && EQUIPMENT_ID_REGEX.test(id);
}

/**
 * Validates a MongoDB ObjectId string strictly (24 hex chars + mongoose check).
 *
 * @param {unknown} id
 * @returns {boolean}
 */
function isValidObjectId(id) {
  return typeof id === 'string' && HEX_24_REGEX.test(id) && mongoose.isValidObjectId(id);
}

/**
 * Builds a MongoDB query for complaint lookup accepting either CMP-YYYY-NNNN
 * (case-insensitive, normalized uppercase) or a 24-hex ObjectId.
 * Returns null if the identifier is malformed.
 *
 * @param {unknown} rawId
 * @returns {{ complaintId: string } | { _id: string } | null}
 */
function buildComplaintLookupQuery(rawId) {
  if (typeof rawId !== 'string') {
    return null;
  }
  const trimmed = rawId.trim();
  const upper = trimmed.toUpperCase();
  if (COMPLAINT_ID_REGEX.test(upper)) {
    return { complaintId: upper };
  }
  if (isValidObjectId(trimmed)) {
    return { _id: trimmed };
  }
  return null;
}

/**
 * Checks whether a value is a string (defends against NoSQL injection objects/arrays).
 *
 * @param {unknown} value
 * @returns {boolean}
 */
function isString(value) {
  return typeof value === 'string';
}

/**
 * Checks whether a value is strictly a boolean (rejects "true"/"false" strings).
 *
 * @param {unknown} value
 * @returns {boolean}
 */
function isStrictBoolean(value) {
  return typeof value === 'boolean';
}

/**
 * Validates an optional imageUrl (https only, or http://localhost in dev/test).
 * Rejects javascript:, data:, relative paths, etc.
 *
 * @param {unknown} value
 * @param {boolean} [allowLocalhostHttp=false]
 * @returns {boolean}
 */
function isValidImageUrl(value, allowLocalhostHttp = false) {
  if (typeof value !== 'string') {
    return false;
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 500) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return true;
    }
    if (
      allowLocalhostHttp &&
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

module.exports = {
  EQUIPMENT_ID_REGEX,
  COMPLAINT_ID_REGEX,
  isValidEquipmentId,
  isValidObjectId,
  buildComplaintLookupQuery,
  isString,
  isStrictBoolean,
  isValidImageUrl,
};
