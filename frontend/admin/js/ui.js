/**
 * LabSentry Shared UI Utilities, Layout Shell & Safe Rendering Helpers
 *
 * Centralizes sidebar navigation, header, notifications, auth guard,
 * XSS-safe HTML escaping, date/currency formatters, and toast alerts.
 */
(function (global) {
  'use strict';

  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDateTime(isoString) {
    if (!isoString) return 'N/A';
    var d = new Date(isoString);
    if (isNaN(d.getTime())) return 'N/A';
    return d.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function formatDate(isoString) {
    if (!isoString) return 'N/A';
    var d = new Date(isoString);
    if (isNaN(d.getTime())) return 'N/A';
    return d.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  }

  function formatCurrency(amount) {
    if (typeof amount !== 'number' || isNaN(amount)) return 'Not specified';
    var sym = (global.LabSentryConfig && global.LabSentryConfig.CURRENCY_SYMBOL) || '$';
    return sym + amount.toLocaleString();
  }

  function statusBadgeHtml(status) {
    var safe = escapeHtml(status || 'Pending');
    var cls = 'badge-status-pending';
    if (status === 'In Progress') cls = 'badge-status-progress';
    else if (status === 'Resolved') cls = 'badge-status-resolved';
    else if (status === 'Duplicate' || status === 'Withdrawn') cls = 'badge-status-muted';
    return '<span class="ls-badge ' + cls + '">' + safe + '</span>';
  }

  function priorityBadgeHtml(priority) {
    if (!priority) return '<span class="ls-badge priority-low">Low</span>';
    if (typeof priority === 'string') {
      var strCls =
        priority === 'High'
          ? 'priority-high'
          : priority === 'Medium'
            ? 'priority-medium'
            : 'priority-low';
      return '<span class="ls-badge ' + strCls + '">' + escapeHtml(priority) + '</span>';
    }
    var level = escapeHtml(priority.level);
    var score = typeof priority.score === 'number' ? priority.score : 0;
    var manualTag = priority.overridden ? ' • Manual' : '';
    var html =
      '<span class="ls-badge ' +
      escapeHtml(priority.badgeClass || 'priority-low') +
      '" title="' +
      escapeHtml(priority.explanation || '') +
      '">' +
      level +
      ' (' +
      score +
      escapeHtml(manualTag) +
      ')</span>';
    if (priority.safetyAlert) {
      html +=
        ' <span class="ls-badge safety-alert-badge" title="Immediate Safety Review Required">' +
        '<i class="bi bi-exclamation-triangle-fill me-1"></i>Safety Alert</span>';
    }
    return html;
  }

  function isSafeImageUrl(url, mode) {
    if (typeof url !== 'string') return false;
    var trimmed = url.trim();
    if (!trimmed) return false;
    if (mode === 'sample' && /^assets\/images\/[a-zA-Z0-9_.-]+$/i.test(trimmed)) {
      return true;
    }
    try {
      var parsed = new URL(trimmed);
      if (parsed.protocol === 'https:') return true;
      if (
        parsed.protocol === 'http:' &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
      ) {
        return true;
      }
      return false;
    } catch (e) {
      return false;
    }
  }

  function failureBadgeHtml(classification) {
    var cls = 'status-normal';
    if (classification === 'Repeated Failure') cls = 'status-repeated';
    else if (classification === 'Monitor') cls = 'status-monitor';
    return '<span class="ls-badge ' + cls + '">' + escapeHtml(classification || 'Normal') + '</span>';
  }

  function recommendationBadgeHtml(rec) {
    var cls = 'rec-monitor';
    if (rec === 'Review for Replacement') cls = 'rec-replace';
    else if (rec === 'Recommend Repair') cls = 'rec-repair';
    else if (rec === 'Schedule Inspection') cls = 'rec-inspect';
    return '<span class="ls-badge ' + cls + '">' + escapeHtml(rec || 'Continue Monitoring') + '</span>';
  }

  function requireAuth() {
    var user = global.LabSentryAPI.getAuthSession();
    if (!user) {
      global.location.replace('login.html');
      return null;
    }
    return user;
  }

  function buildSidebarHtml(activeNav) {
    var navItems = [
      { id: 'dashboard', label: 'Dashboard', href: 'dashboard.html', icon: 'bi-grid-1x2-fill' },
      { id: 'complaints', label: 'All Complaints', href: 'complaints.html', icon: 'bi-clipboard2-pulse-fill' },
      { id: 'equipment', label: 'Equipment Management', href: 'equipment.html', icon: 'bi-pc-display' },
      { id: 'priority', label: 'Priority Analysis', href: 'complaints.html?view=priority', icon: 'bi-shield-exclamation' },
      { id: 'analytics', label: 'Maintenance Insights', href: 'analytics.html', icon: 'bi-graph-up-arrow' }
    ];

    var linksHtml = navItems
      .map(function (item) {
        var activeClass = item.id === activeNav ? ' active' : '';
        return (
          '<a class="ls-nav-link' +
          activeClass +
          '" href="' +
          item.href +
          '">' +
          '<i class="bi ' +
          item.icon +
          '"></i>' +
          '<span>' +
          escapeHtml(item.label) +
          '</span>' +
          '</a>'
        );
      })
      .join('');

    return (
      '<div class="ls-sidebar-brand">' +
      '<a href="dashboard.html" class="d-flex align-items-center gap-2 text-decoration-none text-white">' +
      '<img src="assets/icons/labsentry-logo.svg" alt="LabSentry Logo" width="34" height="34">' +
      '<div>' +
      '<div class="fw-bold lh-1 fs-5">LabSentry</div>' +
      '<small class="text-white-50" style="font-size:0.7rem;">Admin &amp; Intelligence</small>' +
      '</div>' +
      '</a>' +
      '<button class="btn btn-sm btn-outline-light d-lg-none ms-auto" id="closeSidebarBtn" aria-label="Close menu">' +
      '<i class="bi bi-x-lg"></i>' +
      '</button>' +
      '</div>' +
      '<div class="ls-sidebar-section-label">Navigation</div>' +
      '<nav class="ls-sidebar-nav" aria-label="Admin Navigation">' +
      linksHtml +
      '</nav>' +
      '<div class="ls-sidebar-footer">' +
      '<button type="button" id="sidebarLogoutBtn" class="ls-nav-link ls-logout-btn w-100 border-0 text-start">' +
      '<i class="bi bi-box-arrow-left"></i>' +
      '<span>Logout</span>' +
      '</button>' +
      '</div>'
    );
  }

  function buildHeaderHtml(pageTitle, user, mode) {
    var today = new Date().toLocaleDateString(undefined, {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });

    var modeBadge =
      mode === 'sample'
        ? '<span class="badge rounded-pill text-bg-warning text-dark d-none d-md-inline-flex align-items-center gap-1" title="Using temporary sampleData.js — Not connected to MongoDB">' +
          '<i class="bi bi-cone-striped"></i> Sample Data (Dev)' +
          '</span>'
        : '<span class="badge rounded-pill text-bg-success d-none d-md-inline-flex align-items-center gap-1" title="Connected to shared backend API">' +
          '<i class="bi bi-hdd-network-fill"></i> Live Backend API' +
          '</span>';

    var initials = (user && user.name ? user.name : 'Admin')
      .split(' ')
      .map(function (p) {
        return p[0];
      })
      .join('')
      .slice(0, 2)
      .toUpperCase();

    return (
      '<div class="d-flex align-items-center gap-3">' +
      '<button class="btn btn-outline-secondary btn-sm d-lg-none" id="openSidebarBtn" aria-label="Open menu">' +
      '<i class="bi bi-list fs-5"></i>' +
      '</button>' +
      '<div class="d-flex align-items-center gap-2 d-lg-none">' +
      '<img src="assets/icons/labsentry-logo.svg" alt="LabSentry" width="26" height="26">' +
      '</div>' +
      '<div>' +
      '<h1 class="h5 mb-0 fw-bold text-slate-900">' +
      escapeHtml(pageTitle) +
      '</h1>' +
      '<small class="text-muted"><i class="bi bi-calendar3 me-1"></i>' +
      escapeHtml(today) +
      '</small>' +
      '</div>' +
      '</div>' +
      '<div class="d-flex align-items-center gap-2 gap-md-3">' +
      modeBadge +
      '<div class="dropdown">' +
      '<button class="btn btn-light btn-sm border position-relative" id="notificationBtn" data-bs-toggle="dropdown" aria-expanded="false" aria-label="Notifications">' +
      '<i class="bi bi-bell-fill text-secondary"></i>' +
      '<span class="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger d-none" id="notificationCountBadge">0</span>' +
      '</button>' +
      '<div class="dropdown-menu dropdown-menu-end shadow-sm p-0 ls-notif-dropdown" aria-labelledby="notificationBtn">' +
      '<div class="px-3 py-2 border-bottom d-flex justify-content-between align-items-center bg-light">' +
      '<span class="fw-semibold small">Active Lab Alerts</span>' +
      '<span class="badge text-bg-secondary" id="notifTotalText">0</span>' +
      '</div>' +
      '<div id="notificationList" class="list-group list-group-flush" style="max-height: 300px; overflow-y: auto;">' +
      '<div class="p-3 text-muted small text-center">Loading alerts...</div>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '<div class="dropdown">' +
      '<button class="btn btn-light btn-sm border d-flex align-items-center gap-2 dropdown-toggle" data-bs-toggle="dropdown" aria-expanded="false">' +
      '<span class="ls-avatar">' +
      escapeHtml(initials) +
      '</span>' +
      '<span class="d-none d-sm-inline text-start lh-1">' +
      '<span class="d-block fw-semibold small">' +
      escapeHtml(user ? user.name : 'Lab Admin') +
      '</span>' +
      '<small class="text-muted" style="font-size:0.7rem;">' +
      escapeHtml(user ? user.role : 'Administrator') +
      '</small>' +
      '</span>' +
      '</button>' +
      '<ul class="dropdown-menu dropdown-menu-end shadow-sm">' +
      '<li class="px-3 py-2 border-bottom">' +
      '<div class="small fw-semibold">' +
      escapeHtml(user ? user.name : 'Admin') +
      '</div>' +
      '<div class="text-muted" style="font-size:0.75rem;">' +
      escapeHtml(user ? user.email : '') +
      '</div>' +
      '</li>' +
      '<li><button class="dropdown-item small" id="toggleDataModeBtn" type="button">' +
      '<i class="bi bi-arrow-repeat me-2"></i>Switch to ' +
      (mode === 'sample' ? 'Live API Mode' : 'Sample Data Mode') +
      '</button></li>' +
      (mode === 'sample'
        ? '<li><button class="dropdown-item small" id="resetSampleDataBtn" type="button">' +
          '<i class="bi bi-arrow-counterclockwise me-2"></i>Reset Sample Data' +
          '</button></li>'
        : '') +
      '<li><hr class="dropdown-divider"></li>' +
      '<li><button class="dropdown-item small text-danger" id="headerLogoutBtn" type="button">' +
      '<i class="bi bi-box-arrow-left me-2"></i>Logout' +
      '</button></li>' +
      '</ul>' +
      '</div>' +
      '</div>'
    );
  }

  function showToast(message, variant) {
    var container = document.getElementById('lsToastContainer');
    if (!container) {
      container = document.createElement('div');
      container.id = 'lsToastContainer';
      container.className = 'toast-container position-fixed bottom-0 end-0 p-3';
      container.style.zIndex = '1080';
      document.body.appendChild(container);
    }

    var bgClass = 'text-bg-primary';
    if (variant === 'success') bgClass = 'text-bg-success';
    else if (variant === 'danger') bgClass = 'text-bg-danger';
    else if (variant === 'warning') bgClass = 'text-bg-warning';

    var toastEl = document.createElement('div');
    toastEl.className = 'toast align-items-center border-0 ' + bgClass;
    toastEl.setAttribute('role', 'alert');
    toastEl.innerHTML =
      '<div class="d-flex">' +
      '<div class="toast-body">' +
      escapeHtml(message) +
      '</div>' +
      '<button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>' +
      '</div>';
    container.appendChild(toastEl);

    if (global.bootstrap && global.bootstrap.Toast) {
      var t = new global.bootstrap.Toast(toastEl, { delay: 3500 });
      t.show();
      toastEl.addEventListener('hidden.bs.toast', function () {
        toastEl.remove();
      });
    } else {
      global.setTimeout(function () {
        toastEl.remove();
      }, 3500);
    }
  }

  function populateNotifications(complaints, equipment) {
    var listEl = document.getElementById('notificationList');
    var badgeEl = document.getElementById('notificationCountBadge');
    var totalEl = document.getElementById('notifTotalText');
    if (!listEl || !badgeEl || !totalEl) return;

    var alerts = [];
    if (Array.isArray(complaints) && global.LabSentryPriorityEngine) {
      complaints.forEach(function (c) {
        if (c.status === 'Resolved' || c.isDuplicate || c.isWithdrawn) return;
        var p = c.priority || global.LabSentryPriorityEngine.calculatePriority(c);
        if (p.safetyAlert) {
          alerts.push({
            type: 'safety',
            title: 'Safety Alert: ' + c.complaintId,
            sub: c.equipmentId + ' — Immediate review required',
            href: 'complaint-details.html?id=' + encodeURIComponent(c.complaintId)
          });
        } else if (p.level === 'High') {
          alerts.push({
            type: 'high',
            title: 'High Priority (' + p.score + '): ' + c.complaintId,
            sub: c.equipmentId + ' — ' + c.category,
            href: 'complaint-details.html?id=' + encodeURIComponent(c.complaintId)
          });
        }
      });
    }

    if (Array.isArray(complaints) && global.LabSentryFailureDetection) {
      var failures = global.LabSentryFailureDetection.analyzeEquipmentFailures(complaints, equipment || []);
      failures.forEach(function (f) {
        if (f.isRepeatedFailure) {
          alerts.push({
            type: 'failure',
            title: 'Repeated Failure: ' + f.equipmentId,
            sub: f.complaintsLast30Days + ' complaints in last 30 days',
            href: 'equipment.html?id=' + encodeURIComponent(f.equipmentId)
          });
        }
      });
    }

    totalEl.textContent = String(alerts.length);
    if (alerts.length > 0) {
      badgeEl.textContent = alerts.length > 9 ? '9+' : String(alerts.length);
      badgeEl.classList.remove('d-none');
    } else {
      badgeEl.classList.add('d-none');
    }

    if (!alerts.length) {
      listEl.innerHTML = '<div class="p-3 text-muted small text-center">No active safety or failure alerts.</div>';
      return;
    }

    listEl.innerHTML = alerts
      .slice(0, 8)
      .map(function (a) {
        var icon =
          a.type === 'safety'
            ? '<i class="bi bi-exclamation-octagon-fill text-danger me-2"></i>'
            : a.type === 'failure'
              ? '<i class="bi bi-arrow-repeat text-warning me-2"></i>'
              : '<i class="bi bi-fire text-danger me-2"></i>';
        return (
          '<a href="' +
          a.href +
          '" class="list-group-item list-group-item-action py-2 px-3">' +
          '<div class="fw-semibold small d-flex align-items-center">' +
          icon +
          '<span>' +
          escapeHtml(a.title) +
          '</span>' +
          '</div>' +
          '<div class="text-muted" style="font-size:0.75rem;">' +
          escapeHtml(a.sub) +
          '</div>' +
          '</a>'
        );
      })
      .join('');
  }

  function renderSampleModeNotice(containerId) {
    var el = document.getElementById(containerId);
    if (!el) return;
    if (global.LabSentryAPI.getDataMode() === 'sample') {
      el.innerHTML =
        '<div class="alert alert-warning d-flex flex-wrap align-items-center justify-content-between gap-2 py-2 px-3 mb-3 shadow-sm border-warning-subtle" role="status">' +
        '<div class="small">' +
        '<strong><i class="bi bi-info-circle-fill me-1"></i>Development Sample Data Mode:</strong> ' +
        'Displaying temporary local data from <code>sampleData.js</code> (not connected to MongoDB). Switch to <code>api</code> mode in <code>config.js</code> or the profile menu when Member 2\'s backend is ready.' +
        '</div>' +
        '</div>';
    } else {
      el.innerHTML = '';
    }
  }

  function initLayout(options) {
    var user = requireAuth();
    if (!user) return null;

    var opts = options || {};
    var mode = global.LabSentryAPI.getDataMode();

    var sidebarEl = document.getElementById('sidebarContainer');
    var headerEl = document.getElementById('headerContainer');

    if (sidebarEl) {
      sidebarEl.innerHTML = buildSidebarHtml(opts.activeNav || 'dashboard');
    }
    if (headerEl) {
      headerEl.innerHTML = buildHeaderHtml(opts.pageTitle || 'Admin Dashboard', user, mode);
    }

    renderSampleModeNotice('dataModeBanner');

    // Mobile drawer handlers
    var backdrop = document.getElementById('sidebarBackdrop');
    var openBtn = document.getElementById('openSidebarBtn');
    var closeBtn = document.getElementById('closeSidebarBtn');

    function closeDrawer() {
      if (sidebarEl) sidebarEl.classList.remove('open');
      if (backdrop) backdrop.classList.remove('show');
    }

    if (openBtn && sidebarEl) {
      openBtn.addEventListener('click', function () {
        sidebarEl.classList.add('open');
        if (backdrop) backdrop.classList.add('show');
      });
    }
    if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
    if (backdrop) backdrop.addEventListener('click', closeDrawer);

    // Logout handlers
    function handleLogout() {
      global.LabSentryAPI.logout().then(function () {
        global.location.href = 'login.html';
      });
    }

    var sidebarLogout = document.getElementById('sidebarLogoutBtn');
    var headerLogout = document.getElementById('headerLogoutBtn');
    if (sidebarLogout) sidebarLogout.addEventListener('click', handleLogout);
    if (headerLogout) headerLogout.addEventListener('click', handleLogout);

    // Data mode switch & sample reset
    var toggleModeBtn = document.getElementById('toggleDataModeBtn');
    if (toggleModeBtn) {
      toggleModeBtn.addEventListener('click', function () {
        var nextMode = mode === 'sample' ? 'api' : 'sample';
        global.LabSentryAPI.setDataMode(nextMode);
        if (typeof opts.onDataModeChange === 'function') {
          opts.onDataModeChange(nextMode);
        } else {
          global.location.reload();
        }
      });
    }

    var resetBtn = document.getElementById('resetSampleDataBtn');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        global.LabSentryAPI.resetSampleData().then(function () {
          showToast('Sample development data reset to defaults.', 'success');
          global.setTimeout(function () {
            global.location.reload();
          }, 350);
        });
      });
    }

    return user;
  }

  global.LabSentryUI = {
    escapeHtml: escapeHtml,
    isSafeImageUrl: isSafeImageUrl,
    formatDateTime: formatDateTime,
    formatDate: formatDate,
    formatCurrency: formatCurrency,
    statusBadgeHtml: statusBadgeHtml,
    priorityBadgeHtml: priorityBadgeHtml,
    failureBadgeHtml: failureBadgeHtml,
    recommendationBadgeHtml: recommendationBadgeHtml,
    requireAuth: requireAuth,
    initLayout: initLayout,
    populateNotifications: populateNotifications,
    showToast: showToast
  };
})(window);
