
/**
 * LabSentry Member 1 - Central Configuration
 *
 * Production configuration for Render deployment.
 */

(function (root, factory) {
  const config = factory();

  if (typeof module === 'object' && module.exports) {
    module.exports = config;
  } else {
    root.LABSENTRY_CONFIG = config;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {

  // Production student frontend URL
  const BASE_URL = 'https://labsentry-student.onrender.com';

  const COMPLAINT_PAGE_PATH = '/complaint.html';

  // Production backend API URL
  const API_BASE_URL = 'https://labsentry-backend.onrender.com';

  const COMPLAINT_ENDPOINT = '/api/complaints';
  const EQUIPMENT_ENDPOINT = '/api/equipment';

  const COMPLAINT_CATEGORIES = [
    'Hardware',
    'Software',
    'Network',
    'Electrical',
    'Other',
  ];

  const COMPLAINT_SEVERITIES = [
    'Critical',
    'Moderate',
    'Minor'
  ];

  const REQUEST_TIMEOUT_MS = 15000;

  function normalizeBaseUrl(url) {
    return String(url || '').trim().replace(/\/+$/, '');
  }

  function buildComplaintPageUrl(equipmentId, overrideBaseUrl) {
    const base = normalizeBaseUrl(overrideBaseUrl || BASE_URL);

    const cleanPath = COMPLAINT_PAGE_PATH.startsWith('/')
      ? COMPLAINT_PAGE_PATH
      : `/${COMPLAINT_PAGE_PATH}`;

    const url = new URL(`${base}${cleanPath}`);

    url.searchParams.set(
      'equipmentId',
      String(equipmentId || '').trim().toUpperCase()
    );

    return url.toString();
  }

  function getComplaintApiUrl(overrideApiBaseUrl) {
    const apiBase = normalizeBaseUrl(
      overrideApiBaseUrl || API_BASE_URL
    );

    const endpoint = COMPLAINT_ENDPOINT.startsWith('/')
      ? COMPLAINT_ENDPOINT
      : `/${COMPLAINT_ENDPOINT}`;

    return `${apiBase}${endpoint}`;
  }

  function getEquipmentApiUrl(overrideApiBaseUrl) {
    const apiBase = normalizeBaseUrl(
      overrideApiBaseUrl || API_BASE_URL
    );

    const endpoint = EQUIPMENT_ENDPOINT.startsWith('/')
      ? EQUIPMENT_ENDPOINT
      : `/${EQUIPMENT_ENDPOINT}`;

    return `${apiBase}${endpoint}`;
  }

  return {
    APP_NAME: 'LabSentry',
    BASE_URL,
    COMPLAINT_PAGE_PATH,
    API_BASE_URL,
    COMPLAINT_ENDPOINT,
    EQUIPMENT_ENDPOINT,
    COMPLAINT_CATEGORIES,
    COMPLAINT_SEVERITIES,
    REQUEST_TIMEOUT_MS,
    normalizeBaseUrl,
    buildComplaintPageUrl,
    getComplaintApiUrl,
    getEquipmentApiUrl,
  };
});
