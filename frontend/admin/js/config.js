/**
 * LabSentry Admin Module Configuration
 *
 * Switch `DATA_MODE` between:
 *   - 'api'    : Uses Member 2's shared Express + MongoDB backend API (default)
 *   - 'sample' : Uses temporary local sampleData.js (development fallback, NOT MongoDB)
 */
(function (global) {
  'use strict';

  var STORAGE_MODE_KEY = 'labsentry_admin_data_mode';
  var storedMode = null;
  try {
    storedMode = global.localStorage.getItem(STORAGE_MODE_KEY);
  } catch (e) {
    storedMode = null;
  }

  var apiBase =
    (typeof global.LABSENTRY_ADMIN_API_BASE_URL === 'string' &&
      global.LABSENTRY_ADMIN_API_BASE_URL.trim()) ||
    'http://localhost:5000/api';

  var studentBase =
    (typeof global.LABSENTRY_STUDENT_BASE_URL === 'string' &&
      global.LABSENTRY_STUDENT_BASE_URL.trim()) ||
    'http://localhost:5500';

  var DEFAULT_CONFIG = {
    DATA_MODE: storedMode === 'api' || storedMode === 'sample' ? storedMode : 'api',
    API_BASE_URL: apiBase.replace(/\/+$/, ''),
    STUDENT_BASE_URL: studentBase.replace(/\/+$/, ''),
    REQUEST_TIMEOUT_MS: 10000,
    CURRENCY_SYMBOL: '$',
    FAILURE_WINDOW_DAYS: 30,
    AUTH_TOKEN_KEY: 'labsentry_admin_token',
    AUTH_USER_KEY: 'labsentry_admin_user',
    SAMPLE_STATE_KEY: 'labsentry_dev_sample_state_v1',
    STORAGE_MODE_KEY: STORAGE_MODE_KEY
  };

  global.LabSentryConfig = Object.freeze(DEFAULT_CONFIG);
})(window);
