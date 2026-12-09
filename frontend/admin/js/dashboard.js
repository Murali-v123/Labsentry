(function (global) {
  'use strict';

  var chartInstances = {};

  function destroyChart(key) {
    if (chartInstances[key]) {
      chartInstances[key].destroy();
      delete chartInstances[key];
    }
  }

  function renderStats(stats) {
    document.getElementById('statTotal').textContent = String(stats.totalComplaints || 0);
    document.getElementById('statPending').textContent = String(stats.pendingComplaints || 0);
    document.getElementById('statInProgress').textContent = String(stats.inProgressComplaints || 0);
    document.getElementById('statResolved').textContent = String(stats.resolvedComplaints || 0);
    document.getElementById('statHighPriority').textContent = String(stats.highPriorityComplaints || 0);
  }

  function renderSafetyBanner(complaints) {
    var banner = document.getElementById('safetyAlertBanner');
    var ui = global.LabSentryUI;
    var activeSafety = complaints.filter(function (c) {
      return (
        c.priority &&
        c.priority.safetyAlert &&
        c.status !== 'Resolved' &&
        !c.isDuplicate &&
        !c.isWithdrawn
      );
    });

    if (!activeSafety.length) {
      banner.innerHTML = '';
      return;
    }

    var links = activeSafety
      .map(function (c) {
        return (
          '<a class="btn btn-sm btn-danger me-2 mt-1" href="complaint-details.html?id=' +
          encodeURIComponent(c.complaintId) +
          '">' +
          ui.escapeHtml(c.complaintId) +
          ' (' +
          ui.escapeHtml(c.equipmentId) +
          ')</a>'
        );
      })
      .join('');

    banner.innerHTML =
      '<div class="ls-safety-banner p-3 mb-4">' +
      '<div class="d-flex flex-wrap align-items-center justify-content-between gap-2">' +
      '<div>' +
      '<div class="fw-bold text-danger"><i class="bi bi-exclamation-octagon-fill me-2"></i>Immediate Safety Review Alert (' +
      activeSafety.length +
      ')</div>' +
      '<div class="small text-dark">One or more active complaints reported a safety concern and require immediate lab assistant inspection.</div>' +
      '</div>' +
      '<div>' +
      links +
      '</div>' +
      '</div>' +
      '</div>';
  }

  function buildLast6MonthsSeries(complaints) {
    var now = new Date();
    var buckets = [];
    for (var i = 5; i >= 0; i -= 1) {
      var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      var key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
      buckets.push({
        key: key,
        label: d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' }),
        count: 0
      });
    }

    complaints.forEach(function (c) {
      var dt = new Date(c.createdAt || '');
      if (isNaN(dt.getTime())) return;
      var k = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0');
      buckets.forEach(function (b) {
        if (b.key === k) b.count += 1;
      });
    });

    return buckets;
  }

  function renderCharts(complaints, failureAnalysis) {
    if (!global.Chart) return;

    // 1. Monthly Complaint Trends
    destroyChart('monthly');
    var monthly = buildLast6MonthsSeries(complaints);
    chartInstances.monthly = new global.Chart(document.getElementById('monthlyTrendsChart'), {
      type: 'line',
      data: {
        labels: monthly.map(function (m) {
          return m.label;
        }),
        datasets: [
          {
            label: 'Complaints Submitted',
            data: monthly.map(function (m) {
              return m.count;
            }),
            borderColor: '#2563eb',
            backgroundColor: 'rgba(37, 99, 235, 0.12)',
            tension: 0.35,
            fill: true,
            pointRadius: 4
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
      }
    });

    // 2. Complaints by Category
    destroyChart('category');
    var categories = ['Hardware', 'Software', 'Network', 'Electrical'];
    var catCounts = categories.map(function (cat) {
      return complaints.filter(function (c) {
        return c.category === cat;
      }).length;
    });
    chartInstances.category = new global.Chart(document.getElementById('categoryChart'), {
      type: 'bar',
      data: {
        labels: categories,
        datasets: [
          {
            label: 'Complaints',
            data: catCounts,
            backgroundColor: ['#3b82f6', '#8b5cf6', '#06b6d4', '#f59e0b'],
            borderRadius: 6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
      }
    });

    // 3. Status Distribution
    destroyChart('status');
    var statuses = ['Pending', 'In Progress', 'Resolved'];
    var statusCounts = statuses.map(function (st) {
      return complaints.filter(function (c) {
        return c.status === st;
      }).length;
    });
    chartInstances.status = new global.Chart(document.getElementById('statusChart'), {
      type: 'doughnut',
      data: {
        labels: statuses,
        datasets: [
          {
            data: statusCounts,
            backgroundColor: ['#f59e0b', '#3b82f6', '#22c55e']
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom' } }
      }
    });

    // 4. Priority Distribution
    destroyChart('priority');
    var pDist = global.LabSentryPriorityEngine.getPriorityDistribution(complaints);
    chartInstances.priority = new global.Chart(document.getElementById('priorityChart'), {
      type: 'doughnut',
      data: {
        labels: ['High', 'Medium', 'Low'],
        datasets: [
          {
            data: [pDist.High, pDist.Medium, pDist.Low],
            backgroundColor: ['#ef4444', '#f59e0b', '#0ea5e9']
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom' } }
      }
    });

    // 5. Top Equipment by Complaint Count
    destroyChart('topEq');
    var topEq = failureAnalysis
      .slice()
      .sort(function (a, b) {
        return b.totalComplaints - a.totalComplaints;
      })
      .slice(0, 5);
    chartInstances.topEq = new global.Chart(document.getElementById('topEquipmentChart'), {
      type: 'bar',
      data: {
        labels: topEq.map(function (e) {
          return e.equipmentId;
        }),
        datasets: [
          {
            label: 'Total Genuine Complaints',
            data: topEq.map(function (e) {
              return e.totalComplaints;
            }),
            backgroundColor: '#0f172a',
            borderRadius: 6
          }
        ]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { x: { beginAtZero: true, ticks: { precision: 0 } } }
      }
    });
  }

  function renderRecentComplaintsTable(complaints) {
    var wrap = document.getElementById('recentComplaintsWrap');
    var ui = global.LabSentryUI;

    if (!complaints.length) {
      wrap.innerHTML = '<div class="text-center py-4 text-muted">No complaints recorded yet.</div>';
      return;
    }

    var rows = complaints
      .slice(0, 6)
      .map(function (c) {
        return (
          '<tr>' +
          '<td><a class="fw-semibold text-decoration-none" href="complaint-details.html?id=' +
          encodeURIComponent(c.complaintId) +
          '">' +
          ui.escapeHtml(c.complaintId) +
          '</a></td>' +
          '<td><code>' +
          ui.escapeHtml(c.equipmentId) +
          '</code></td>' +
          '<td>' +
          ui.escapeHtml(c.category) +
          '</td>' +
          '<td class="ls-description-cell" title="' +
          ui.escapeHtml(c.description) +
          '">' +
          ui.escapeHtml(c.description) +
          '</td>' +
          '<td>' +
          ui.priorityBadgeHtml(c.priority) +
          '</td>' +
          '<td>' +
          ui.statusBadgeHtml(c.status) +
          '</td>' +
          '</tr>'
        );
      })
      .join('');

    wrap.innerHTML =
      '<table class="table table-hover align-middle ls-table mb-0">' +
      '<thead><tr>' +
      '<th>Complaint ID</th>' +
      '<th>Equipment</th>' +
      '<th>Category</th>' +
      '<th>Description</th>' +
      '<th>Priority</th>' +
      '<th>Status</th>' +
      '</tr></thead>' +
      '<tbody>' +
      rows +
      '</tbody></table>';
  }

  function renderRepeatedFailures(failureAnalysis) {
    var container = document.getElementById('repeatedFailuresList');
    var ui = global.LabSentryUI;

    var flagged = failureAnalysis.filter(function (f) {
      return f.complaintsLast30Days >= 2;
    });

    if (!flagged.length) {
      container.innerHTML =
        '<div class="text-center py-4 text-muted small">No equipment currently meets Monitor (2) or Repeated Failure (3+) thresholds in the last 30 days.</div>';
      return;
    }

    container.innerHTML = flagged
      .slice(0, 5)
      .map(function (f) {
        return (
          '<div class="border rounded p-2 mb-2 bg-light-subtle">' +
          '<div class="d-flex justify-content-between align-items-center mb-1">' +
          '<a href="equipment.html?id=' +
          encodeURIComponent(f.equipmentId) +
          '" class="fw-semibold text-decoration-none">' +
          ui.escapeHtml(f.equipmentId) +
          '</a>' +
          ui.failureBadgeHtml(f.classification) +
          '</div>' +
          '<div class="small text-muted">' +
          ui.escapeHtml(f.labNumber) +
          ' &bull; <strong>' +
          f.complaintsLast30Days +
          '</strong> in last 30d &bull; Top: ' +
          ui.escapeHtml(f.mostCommonCategory) +
          '</div>' +
          '</div>'
        );
      })
      .join('');
  }

  function loadDashboard() {
    var errBanner = document.getElementById('dashboardErrorBanner');
    errBanner.innerHTML = '';

    Promise.all([global.LabSentryAPI.getDashboardStats(), global.LabSentryAPI.getEquipment()])
      .then(function (results) {
        var dashRes = results[0];
        var eqRes = results[1];

        if (dashRes.truncated) {
          errBanner.innerHTML =
            '<div class="alert alert-warning py-2 small" role="status">' +
            '<strong>Notice:</strong> More than 5,000 complaints exist; client-side charts reflect the latest 5,000 records while KPIs reflect all-time database totals.' +
            '</div>';
        }

        var sortedComplaints = global.LabSentryPriorityEngine.enrichAndSortComplaints(dashRes.complaints);
        var failureAnalysis = global.LabSentryFailureDetection.analyzeEquipmentFailures(
          sortedComplaints,
          eqRes.items,
          global.LabSentryConfig.FAILURE_WINDOW_DAYS
        );

        renderStats(dashRes.stats);
        renderSafetyBanner(sortedComplaints);
        renderCharts(sortedComplaints, failureAnalysis);
        renderRecentComplaintsTable(sortedComplaints);
        renderRepeatedFailures(failureAnalysis);
        global.LabSentryUI.populateNotifications(sortedComplaints, eqRes.items);
      })
      .catch(function (err) {
        errBanner.innerHTML =
          '<div class="alert alert-danger d-flex justify-content-between align-items-center" role="alert">' +
          '<div><strong>Failed to load dashboard:</strong> ' +
          global.LabSentryUI.escapeHtml(err.message) +
          '</div>' +
          '<button class="btn btn-sm btn-outline-danger" id="retryDashBtn">Retry</button>' +
          '</div>';
        var retry = document.getElementById('retryDashBtn');
        if (retry) retry.addEventListener('click', loadDashboard);
      });
  }

  document.addEventListener('DOMContentLoaded', function () {
    var user = global.LabSentryUI.initLayout({
      activeNav: 'dashboard',
      pageTitle: 'Admin Dashboard'
    });
    if (!user) return;
    loadDashboard();
  });
})(window);
