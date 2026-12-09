/**
 * LabSentry Centralized Admin API Layer
 *
 * Switches cleanly between:
 *   - 'api'    mode: Member 2's shared Express + MongoDB backend (default)
 *   - 'sample' mode: Temporary local development fallback (LabSentrySampleData)
 */
(function (global) {
  'use strict';

  var MAX_PAGINATION_PAGES = 50;

  function getConfig() {
    return global.LabSentryConfig || {};
  }

  function getDataMode() {
    var cfg = getConfig();
    try {
      var saved = global.localStorage.getItem(cfg.STORAGE_MODE_KEY);
      if (saved === 'api' || saved === 'sample') return saved;
    } catch (e) {
      // ignore
    }
    return cfg.DATA_MODE || 'api';
  }

  function setDataMode(mode) {
    if (mode !== 'api' && mode !== 'sample') {
      throw new Error('Invalid data mode: ' + mode);
    }
    var cfg = getConfig();
    try {
      global.localStorage.setItem(cfg.STORAGE_MODE_KEY, mode);
    } catch (e) {
      // ignore
    }
    return mode;
  }

  function getAuthToken() {
    try {
      return global.sessionStorage.getItem(getConfig().AUTH_TOKEN_KEY) || null;
    } catch (e) {
      return null;
    }
  }

  function getAuthSession() {
    var cfg = getConfig();
    var mode = getDataMode();
    try {
      var rawUser = global.sessionStorage.getItem(cfg.AUTH_USER_KEY);
      var token = getAuthToken();
      if (rawUser && token) {
        return JSON.parse(rawUser);
      }
      // Only auto-provide a dev session in sample mode
      var loggedOutFlag = global.sessionStorage.getItem('labsentry_logged_out');
      if (mode === 'sample' && !loggedOutFlag) {
        var devUser = {
          name: 'Arjun Nair',
          role: 'Lab Assistant (Dev Demo)',
          email: 'admin-demo@labsentry.local',
          isSampleSession: true
        };
        global.sessionStorage.setItem(cfg.AUTH_TOKEN_KEY, 'dev-sample-session-token');
        global.sessionStorage.setItem(cfg.AUTH_USER_KEY, JSON.stringify(devUser));
        return devUser;
      }
    } catch (e) {
      // ignore
    }
    return null;
  }

  function saveAuthSession(user, token) {
    var cfg = getConfig();
    try {
      global.sessionStorage.removeItem('labsentry_logged_out');
      global.sessionStorage.removeItem('labsentry_session_expired');
      global.sessionStorage.setItem(cfg.AUTH_TOKEN_KEY, token);
      global.sessionStorage.setItem(cfg.AUTH_USER_KEY, JSON.stringify(user));
    } catch (e) {
      // ignore
    }
  }

  function clearAuthSession() {
    var cfg = getConfig();
    try {
      global.sessionStorage.removeItem(cfg.AUTH_TOKEN_KEY);
      global.sessionStorage.removeItem(cfg.AUTH_USER_KEY);
      global.sessionStorage.setItem('labsentry_logged_out', '1');
    } catch (e) {
      // ignore
    }
  }

  function normalizeComplaint(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var notes = [];
    if (Array.isArray(raw.maintenanceNotes)) {
      notes = raw.maintenanceNotes;
    } else if (typeof raw.maintenanceNotes === 'string' && raw.maintenanceNotes.trim()) {
      notes = [{ note: raw.maintenanceNotes.trim(), addedBy: 'Admin', createdAt: raw.updatedAt || raw.createdAt }];
    }

    return Object.assign({}, raw, {
      _id: raw._id || null,
      complaintId: raw.complaintId || raw._id || '',
      equipmentId: raw.equipmentId || '',
      labNumber: raw.labNumber || '',
      category: raw.category || '',
      description: raw.description || '',
      severity: raw.severity || 'Minor',
      safetyConcern: Boolean(raw.safetyConcern),
      multipleUsersAffected: Boolean(raw.multipleUsersAffected),
      equipmentUnavailable: Boolean(raw.equipmentUnavailable),
      status: raw.status || 'Pending',
      isDuplicate: Boolean(raw.isDuplicate) || raw.status === 'Duplicate',
      isWithdrawn: Boolean(raw.isWithdrawn) || raw.status === 'Withdrawn',
      priority: raw.priority || null,
      priorityScore: typeof raw.priorityScore === 'number' ? raw.priorityScore : null,
      priorityOverridden: Boolean(raw.priorityOverridden),
      imageUrl: raw.imageUrl || null,
      submittedBy: raw.submittedBy || '',
      createdAt: raw.createdAt || null,
      updatedAt: raw.updatedAt || null,
      resolvedAt: raw.resolvedAt || null,
      maintenanceNotes: notes
    });
  }

  function normalizeEquipment(raw) {
    if (!raw || typeof raw !== 'object') return null;
    return Object.assign({}, raw, {
      equipmentId: raw.equipmentId || raw._id || '',
      equipmentName: raw.equipmentName || raw.name || '',
      equipmentType: raw.equipmentType || '',
      labNumber: raw.labNumber || '',
      purchaseDate: raw.purchaseDate || null,
      condition: raw.condition || 'Good',
      previousRepairs: typeof raw.previousRepairs === 'number' ? raw.previousRepairs : 0,
      maintenanceStatus: raw.maintenanceStatus || 'Operational',
      estimatedRepairCost:
        typeof raw.estimatedRepairCost === 'number' ? raw.estimatedRepairCost : null,
      estimatedReplacementCost:
        typeof raw.estimatedReplacementCost === 'number' ? raw.estimatedReplacementCost : null,
      specs: raw.specs || '',
      serialNumber: raw.serialNumber || '',
      qrCodeId: raw.qrCodeId || '',
      qrVersion: typeof raw.qrVersion === 'number' ? raw.qrVersion : 1,
      qrTargetUrl: raw.qrTargetUrl || '',
      qrDataUrl: raw.qrDataUrl || '',
      isActive: raw.isActive !== false
    });
  }

  function apiFetchRaw(path, options) {
    var cfg = getConfig();
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timeoutId = null;

    if (controller) {
      timeoutId = global.setTimeout(function () {
        controller.abort();
      }, cfg.REQUEST_TIMEOUT_MS || 10000);
    }

    var headers = Object.assign(
      {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      (options && options.headers) || {}
    );

    var token = getAuthToken();
    if (token) {
      headers.Authorization = 'Bearer ' + token;
    }

    return global
      .fetch(cfg.API_BASE_URL + path, {
        method: (options && options.method) || 'GET',
        headers: headers,
        body: options && options.body ? JSON.stringify(options.body) : undefined,
        signal: controller ? controller.signal : undefined
      })
      .then(function (res) {
        if (timeoutId) global.clearTimeout(timeoutId);

        return res
          .json()
          .catch(function () {
            return null;
          })
          .then(function (json) {
            if (res.status === 401) {
              clearAuthSession();
              try {
                global.sessionStorage.setItem('labsentry_session_expired', '1');
              } catch (e) {
                // ignore
              }
              var isLoginPage = /login\.html$/i.test(global.location.pathname || '');
              if (!isLoginPage && (!options || !options.skipAuthRedirect)) {
                global.location.replace('login.html');
              }
              var unauthMsg =
                (json && json.message) || 'Session expired. Please sign in again.';
              var unauthErr = new Error(unauthMsg);
              unauthErr.status = 401;
              unauthErr.isAuthError = true;
              throw unauthErr;
            }

            if (res.status === 403) {
              var forbidMsg =
                (json && json.message) || 'Access denied. Admin privileges required.';
              var forbidErr = new Error(forbidMsg);
              forbidErr.status = 403;
              throw forbidErr;
            }

            if (!res.ok) {
              var msg = (json && (json.message || json.error)) || 'Request failed with HTTP ' + res.status;
              if (json && Array.isArray(json.errors) && json.errors.length) {
                msg += ' (' + json.errors.join('; ') + ')';
              }
              var err = new Error(msg);
              err.status = res.status;
              err.errors = json && json.errors;
              throw err;
            }

            if (!json) {
              throw new Error('Invalid JSON response received from server (HTTP ' + res.status + ').');
            }
            return json;
          });
      })
      .catch(function (err) {
        if (timeoutId) global.clearTimeout(timeoutId);
        if (err && err.name === 'AbortError') {
          throw new Error('Backend API request timed out. Check if the backend server is running.');
        }
        if (err && err.message === 'Failed to fetch') {
          throw new Error(
            'Unable to connect to backend API at ' + cfg.API_BASE_URL + '.'
          );
        }
        throw err;
      });
  }

  function apiFetch(path, options) {
    return apiFetchRaw(path, options).then(function (json) {
      return json && json.data !== undefined ? json.data : json;
    });
  }

  function computeStatsFromComplaints(complaints) {
    var enriched = global.LabSentryPriorityEngine
      ? global.LabSentryPriorityEngine.enrichAndSortComplaints(complaints)
      : complaints;

    var total = enriched.length;
    var pending = 0;
    var inProgress = 0;
    var resolved = 0;
    var highPriority = 0;
    var safetyAlerts = 0;

    enriched.forEach(function (c) {
      if (c.status === 'Pending') pending += 1;
      else if (c.status === 'In Progress') inProgress += 1;
      else if (c.status === 'Resolved') resolved += 1;

      var level = typeof c.priority === 'string' ? c.priority : c.priority && c.priority.level;
      if (level === 'High' && c.status !== 'Duplicate' && c.status !== 'Withdrawn') {
        highPriority += 1;
      }
      var hasSafety = (c.priority && c.priority.safetyAlert) || Boolean(c.safetyConcern);
      if (hasSafety && c.status !== 'Resolved' && c.status !== 'Duplicate' && c.status !== 'Withdrawn') {
        safetyAlerts += 1;
      }
    });

    return {
      totalComplaints: total,
      pendingComplaints: pending,
      inProgressComplaints: inProgress,
      resolvedComplaints: resolved,
      highPriorityComplaints: highPriority,
      activeSafetyAlerts: safetyAlerts
    };
  }

  function simulateSampleDelay(fn) {
    return new Promise(function (resolve, reject) {
      global.setTimeout(function () {
        try {
          resolve(fn());
        } catch (err) {
          reject(err);
        }
      }, 120);
    });
  }

  var API = {
    getDataMode: getDataMode,
    setDataMode: setDataMode,
    getAuthSession: getAuthSession,
    clearAuthSession: clearAuthSession,

    login: function (credentials) {
      if (getDataMode() === 'sample') {
        return simulateSampleDelay(function () {
          var username = (credentials && credentials.email) || 'admin-demo@labsentry.local';
          if (!credentials || !credentials.password) {
            throw new Error('Please enter a demo password to continue in Sample Mode.');
          }
          var user = {
            name: credentials.name || 'Arjun Nair',
            role: 'Lab Assistant (Dev Demo)',
            email: username,
            isSampleSession: true
          };
          saveAuthSession(user, 'dev-sample-session-token');
          return { user: user, source: 'sample' };
        });
      }

      return apiFetch('/auth/login', {
        method: 'POST',
        body: credentials,
        skipAuthRedirect: true
      }).then(function (data) {
        if (!data || !data.token || !data.user) {
          throw new Error('Login response missing token or user object.');
        }
        saveAuthSession(data.user, data.token);
        return { user: data.user, source: 'api' };
      });
    },

    logout: function () {
      clearAuthSession();
      return Promise.resolve({ ok: true });
    },

    getAllComplaints: function (filters) {
      if (getDataMode() === 'sample') {
        return simulateSampleDelay(function () {
          var list = global.LabSentrySampleData.getAllComplaints().map(normalizeComplaint);
          if (filters && filters.status && filters.status !== 'All') {
            list = list.filter(function (c) {
              return c.status === filters.status;
            });
          }
          if (filters && filters.category && filters.category !== 'All') {
            list = list.filter(function (c) {
              return c.category === filters.category;
            });
          }
          return { items: list, truncated: false, source: 'sample' };
        });
      }

      var allItems = [];
      var truncated = false;

      function fetchPage(page) {
        var query = new URLSearchParams();
        query.set('page', String(page));
        query.set('limit', '100');
        if (filters) {
          Object.keys(filters).forEach(function (k) {
            if (k !== 'page' && k !== 'limit' && filters[k] && filters[k] !== 'All') {
              query.set(k, filters[k]);
            }
          });
        }
        return apiFetchRaw('/complaints?' + query.toString()).then(function (json) {
          var pageItems = Array.isArray(json.data) ? json.data : [];
          pageItems.forEach(function (item) {
            var norm = normalizeComplaint(item);
            if (norm) allItems.push(norm);
          });

          var totalPages =
            (json.pagination && Number(json.pagination.totalPages)) || 1;
          if (page < totalPages) {
            if (page >= MAX_PAGINATION_PAGES) {
              truncated = true;
              return { items: allItems, truncated: true, source: 'api' };
            }
            return fetchPage(page + 1);
          }
          return { items: allItems, truncated: truncated, source: 'api' };
        });
      }

      return fetchPage(1);
    },

    getComplaints: function (filters) {
      return API.getAllComplaints(filters);
    },

    getComplaintById: function (id) {
      if (!id) return Promise.reject(new Error('Complaint ID is required.'));

      if (getDataMode() === 'sample') {
        return simulateSampleDelay(function () {
          var item = global.LabSentrySampleData.getComplaintById(id);
          if (!item) throw new Error('Complaint "' + id + '" was not found.');
          return { item: normalizeComplaint(item), source: 'sample' };
        });
      }

      return apiFetch('/complaints/' + encodeURIComponent(id)).then(function (data) {
        var c = data && data.complaint ? data.complaint : data;
        if (!c) throw new Error('Complaint "' + id + '" was not found.');
        return { item: normalizeComplaint(c), source: 'api' };
      });
    },

    updateComplaintStatus: function (id, payload) {
      if (!id) return Promise.reject(new Error('Complaint ID is required.'));
      var allowedStatuses = ['Pending', 'In Progress', 'Resolved', 'Duplicate', 'Withdrawn'];
      if (payload && payload.status && allowedStatuses.indexOf(payload.status) === -1) {
        return Promise.reject(new Error('Invalid complaint status: ' + payload.status));
      }

      if (getDataMode() === 'sample') {
        return simulateSampleDelay(function () {
          var session = getAuthSession();
          var updated = global.LabSentrySampleData.updateComplaintStatus(
            id,
            Object.assign({}, payload, { updatedBy: session ? session.name : 'Lab Admin' })
          );
          if (!updated) throw new Error('Complaint "' + id + '" could not be updated.');
          return { item: normalizeComplaint(updated), source: 'sample' };
        });
      }

      return apiFetch('/complaints/' + encodeURIComponent(id) + '/status', {
        method: 'PATCH',
        body: payload
      }).then(function (data) {
        var c = data && data.complaint ? data.complaint : data;
        return { item: normalizeComplaint(c), source: 'api' };
      });
    },

    updateComplaintPriority: function (id, payload) {
      if (!id) return Promise.reject(new Error('Complaint ID is required.'));
      if (getDataMode() === 'sample') {
        return Promise.reject(new Error('Manual priority override is only available in Live API mode.'));
      }
      return apiFetch('/complaints/' + encodeURIComponent(id) + '/priority', {
        method: 'PATCH',
        body: payload
      }).then(function (data) {
        return { item: normalizeComplaint(data), source: 'api' };
      });
    },

    getEquipment: function () {
      if (getDataMode() === 'sample') {
        return simulateSampleDelay(function () {
          var items = global.LabSentrySampleData.getAllEquipment().map(normalizeEquipment);
          return { items: items, source: 'sample' };
        });
      }

      return apiFetch('/equipment?includeInactive=true').then(function (data) {
        var arr = Array.isArray(data) ? data : data && Array.isArray(data.equipment) ? data.equipment : [];
        return { items: arr.map(normalizeEquipment).filter(Boolean), source: 'api' };
      });
    },

    getEquipmentById: function (equipmentId) {
      if (!equipmentId) return Promise.reject(new Error('Equipment ID is required.'));

      if (getDataMode() === 'sample') {
        return simulateSampleDelay(function () {
          var item = global.LabSentrySampleData.getEquipmentById(equipmentId);
          if (!item) throw new Error('Equipment "' + equipmentId + '" was not found.');
          return { item: normalizeEquipment(item), source: 'sample' };
        });
      }

      return apiFetch('/equipment/' + encodeURIComponent(equipmentId)).then(function (data) {
        var eq = data && data.equipment ? data.equipment : data;
        if (!eq) throw new Error('Equipment "' + equipmentId + '" was not found.');
        return { item: normalizeEquipment(eq), source: 'api' };
      });
    },

    createEquipment: function (payload) {
      if (getDataMode() === 'sample') {
        return Promise.reject(new Error('Equipment registration is only available in Live API mode.'));
      }
      return apiFetch('/equipment', {
        method: 'POST',
        body: payload
      }).then(function (data) {
        return { item: normalizeEquipment(data), source: 'api' };
      });
    },

    updateEquipment: function (equipmentId, payload) {
      if (!equipmentId) return Promise.reject(new Error('Equipment ID is required.'));
      if (getDataMode() === 'sample') {
        return Promise.reject(new Error('Equipment updates are only available in Live API mode.'));
      }
      return apiFetch('/equipment/' + encodeURIComponent(equipmentId), {
        method: 'PATCH',
        body: payload
      }).then(function (data) {
        return { item: normalizeEquipment(data), source: 'api' };
      });
    },

    getEquipmentQr: function (equipmentId) {
      if (!equipmentId) return Promise.reject(new Error('Equipment ID is required.'));
      if (getDataMode() === 'sample') {
        return Promise.reject(new Error('Dynamic QR API is only available in Live API mode.'));
      }
      return apiFetch('/equipment/' + encodeURIComponent(equipmentId) + '/qr').then(function (data) {
        return { item: data, source: 'api' };
      });
    },

    regenerateEquipmentQr: function (equipmentId) {
      if (!equipmentId) return Promise.reject(new Error('Equipment ID is required.'));
      if (getDataMode() === 'sample') {
        return Promise.reject(new Error('QR regeneration is only available in Live API mode.'));
      }
      return apiFetch('/equipment/' + encodeURIComponent(equipmentId) + '/regenerate-qr', {
        method: 'POST'
      }).then(function (data) {
        return { item: normalizeEquipment(data), source: 'api' };
      });
    },

    getEquipmentComplaints: function (equipmentId) {
      if (!equipmentId) return Promise.reject(new Error('Equipment ID is required.'));

      if (getDataMode() === 'sample') {
        return simulateSampleDelay(function () {
          var list = global.LabSentrySampleData.getEquipmentComplaints(equipmentId).map(normalizeComplaint);
          return { items: list, source: 'sample' };
        });
      }

      return apiFetch('/equipment/' + encodeURIComponent(equipmentId) + '/complaints').then(function (data) {
        var arr = Array.isArray(data) ? data : data && Array.isArray(data.complaints) ? data.complaints : [];
        return { items: arr.map(normalizeComplaint).filter(Boolean), source: 'api' };
      });
    },

    getDashboardStats: function () {
      if (getDataMode() === 'sample') {
        return API.getAllComplaints().then(function (res) {
          return {
            stats: computeStatsFromComplaints(res.items),
            complaints: res.items,
            truncated: false,
            source: 'sample'
          };
        });
      }

      return Promise.all([apiFetch('/dashboard/stats'), API.getAllComplaints()]).then(function (results) {
        var backendStats = results[0];
        var complaintsRes = results[1];
        if (!backendStats || typeof backendStats !== 'object') {
          throw new Error('Backend statistics unavailable.');
        }
        return {
          stats: backendStats,
          complaints: complaintsRes.items,
          truncated: Boolean(complaintsRes.truncated),
          source: 'api'
        };
      });
    },

    resetSampleData: function () {
      if (getDataMode() !== 'sample') {
        return Promise.reject(new Error('Reset is only available in Sample Data mode.'));
      }
      return simulateSampleDelay(function () {
        global.LabSentrySampleData.resetSampleData();
        return { ok: true };
      });
    }
  };

  global.LabSentryAPI = API;
})(window);
