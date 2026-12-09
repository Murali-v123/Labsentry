(function (global) {
  'use strict';

  var PAGE_SIZE = 8;
  var allComplaints = [];
  var currentPage = 1;
  var isPriorityView = false;

  function getQueryParam(name) {
    var params = new URLSearchParams(global.location.search);
    return params.get(name);
  }

  function renderPrioritySummary(complaints) {
    var panel = document.getElementById('prioritySummaryPanel');
    var badgesEl = document.getElementById('prioritySummaryBadges');
    if (!isPriorityView) {
      panel.classList.add('d-none');
      return;
    }
    panel.classList.remove('d-none');
    var dist = global.LabSentryPriorityEngine.getPriorityDistribution(complaints);
    badgesEl.innerHTML =
      '<span class="ls-badge priority-high">High: ' + dist.High + '</span>' +
      '<span class="ls-badge priority-medium">Medium: ' + dist.Medium + '</span>' +
      '<span class="ls-badge priority-low">Low: ' + dist.Low + '</span>' +
      '<span class="ls-badge safety-alert-badge"><i class="bi bi-exclamation-triangle-fill me-1"></i>Active Safety Alerts: ' + dist.safetyAlerts + '</span>';
  }

  function applyFiltersAndSort() {
    var search = document.getElementById('searchInput').value.trim().toLowerCase();
    var category = document.getElementById('categoryFilter').value;
    var status = document.getElementById('statusFilter').value;
    var priority = document.getElementById('priorityFilter').value;
    var sortBy = document.getElementById('sortSelect').value;

    var filtered = allComplaints.filter(function (c) {
      if (category !== 'All' && c.category !== category) return false;
      if (status !== 'All' && c.status !== status) return false;

      if (priority === 'Safety') {
        if (!c.priority || !c.priority.safetyAlert) return false;
      } else if (priority !== 'All') {
        if (!c.priority || c.priority.level !== priority) return false;
      }

      if (search) {
        var hay = [c.complaintId, c.equipmentId, c.labNumber, c.description]
          .join(' ')
          .toLowerCase();
        if (hay.indexOf(search) === -1) return false;
      }
      return true;
    });

    filtered.sort(function (a, b) {
      if (sortBy === 'priority_desc') {
        return global.LabSentryPriorityEngine.sortByPriorityDesc(a, b);
      }
      if (sortBy === 'priority_asc') {
        return (a.priority.score || 0) - (b.priority.score || 0);
      }
      var da = new Date(a.createdAt || 0).getTime();
      var db = new Date(b.createdAt || 0).getTime();
      return sortBy === 'date_asc' ? da - db : db - da;
    });

    return filtered;
  }

  function renderTable() {
    var wrap = document.getElementById('complaintsTableWrap');
    var countText = document.getElementById('resultsCountText');
    var paginationWrap = document.getElementById('paginationWrap');
    var showExplanation = document.getElementById('showExplanationToggle').checked;
    var ui = global.LabSentryUI;

    var filtered = applyFiltersAndSort();
    var total = filtered.length;
    var totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;

    var startIdx = (currentPage - 1) * PAGE_SIZE;
    var pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);

    countText.textContent =
      'Showing ' +
      (total === 0 ? 0 : startIdx + 1) +
      '–' +
      Math.min(startIdx + PAGE_SIZE, total) +
      ' of ' +
      total +
      ' complaint(s)';

    if (!pageItems.length) {
      wrap.innerHTML =
        '<div class="text-center py-5 text-muted">' +
        '<i class="bi bi-search fs-2 d-block mb-2"></i>' +
        'No complaints match your current search or filter criteria.' +
        '</div>';
      paginationWrap.innerHTML = '';
      return;
    }

    var rowsHtml = pageItems
      .map(function (c) {
        var explainHtml = showExplanation
          ? '<div class="small text-muted mt-1"><i class="bi bi-cpu me-1"></i>' +
            ui.escapeHtml(c.priority.explanation) +
            '</div>'
          : '';
        return (
          '<tr>' +
          '<td><a class="fw-semibold text-decoration-none" href="complaint-details.html?id=' +
          encodeURIComponent(c.complaintId) +
          '">' +
          ui.escapeHtml(c.complaintId) +
          '</a></td>' +
          '<td><a class="text-decoration-none" href="equipment.html?id=' +
          encodeURIComponent(c.equipmentId) +
          '"><code>' +
          ui.escapeHtml(c.equipmentId) +
          '</code></a><div class="small text-muted">' +
          ui.escapeHtml(c.labNumber || '') +
          '</div></td>' +
          '<td>' +
          ui.escapeHtml(c.category) +
          '</td>' +
          '<td><div class="ls-description-cell" title="' +
          ui.escapeHtml(c.description) +
          '">' +
          ui.escapeHtml(c.description) +
          '</div>' +
          explainHtml +
          '</td>' +
          '<td class="small text-nowrap">' +
          ui.escapeHtml(ui.formatDateTime(c.createdAt)) +
          '</td>' +
          '<td>' +
          ui.priorityBadgeHtml(c.priority) +
          '</td>' +
          '<td>' +
          ui.statusBadgeHtml(c.status) +
          '</td>' +
          '<td class="text-end">' +
          '<a class="btn btn-sm btn-outline-primary" href="complaint-details.html?id=' +
          encodeURIComponent(c.complaintId) +
          '">Details</a>' +
          '</td>' +
          '</tr>'
        );
      })
      .join('');

    wrap.innerHTML =
      '<table class="table table-hover align-middle ls-table mb-0">' +
      '<thead><tr>' +
      '<th>Complaint ID</th>' +
      '<th>Equipment ID</th>' +
      '<th>Category</th>' +
      '<th>Description</th>' +
      '<th>Submitted</th>' +
      '<th>Priority</th>' +
      '<th>Status</th>' +
      '<th class="text-end">Action</th>' +
      '</tr></thead>' +
      '<tbody>' +
      rowsHtml +
      '</tbody></table>';

    renderPagination(totalPages);
  }

  function renderPagination(totalPages) {
    var paginationWrap = document.getElementById('paginationWrap');
    if (totalPages <= 1) {
      paginationWrap.innerHTML = '';
      return;
    }

    var btns = [];
    btns.push(
      '<li class="page-item ' +
        (currentPage === 1 ? 'disabled' : '') +
        '"><button class="page-link" data-page="' +
        (currentPage - 1) +
        '">Previous</button></li>'
    );

    for (var p = 1; p <= totalPages; p += 1) {
      btns.push(
        '<li class="page-item ' +
          (p === currentPage ? 'active' : '') +
          '"><button class="page-link" data-page="' +
          p +
          '">' +
          p +
          '</button></li>'
      );
    }

    btns.push(
      '<li class="page-item ' +
        (currentPage === totalPages ? 'disabled' : '') +
        '"><button class="page-link" data-page="' +
        (currentPage + 1) +
        '">Next</button></li>'
    );

    paginationWrap.innerHTML =
      '<span class="small text-muted">Page ' +
      currentPage +
      ' of ' +
      totalPages +
      '</span><ul class="pagination pagination-sm mb-0">' +
      btns.join('') +
      '</ul>';

    paginationWrap.querySelectorAll('button[data-page]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var next = Number(btn.getAttribute('data-page'));
        if (next >= 1 && next <= totalPages) {
          currentPage = next;
          renderTable();
        }
      });
    });
  }

  function loadComplaints() {
    var errBanner = document.getElementById('complaintsErrorBanner');
    errBanner.innerHTML = '';

    Promise.all([global.LabSentryAPI.getComplaints(), global.LabSentryAPI.getEquipment()])
      .then(function (results) {
        var compRes = results[0];
        var eqRes = results[1];
        allComplaints = global.LabSentryPriorityEngine.enrichAndSortComplaints(compRes.items);
        renderPrioritySummary(allComplaints);
        global.LabSentryUI.populateNotifications(allComplaints, eqRes.items);
        renderTable();
      })
      .catch(function (err) {
        errBanner.innerHTML =
          '<div class="alert alert-danger d-flex justify-content-between align-items-center" role="alert">' +
          '<div><strong>Failed to load complaints:</strong> ' +
          global.LabSentryUI.escapeHtml(err.message) +
          '</div>' +
          '<button class="btn btn-sm btn-outline-danger" id="retryComplaintsBtn">Retry</button>' +
          '</div>';
        var retry = document.getElementById('retryComplaintsBtn');
        if (retry) retry.addEventListener('click', loadComplaints);
      });
  }

  document.addEventListener('DOMContentLoaded', function () {
    isPriorityView = getQueryParam('view') === 'priority';

    var user = global.LabSentryUI.initLayout({
      activeNav: isPriorityView ? 'priority' : 'complaints',
      pageTitle: isPriorityView ? 'Priority Analysis & Triage' : 'All Complaints'
    });
    if (!user) return;

    if (isPriorityView) {
      document.getElementById('tableTitle').textContent = 'Priority-Ranked Complaints';
      document.getElementById('showExplanationToggle').checked = true;
    }

    ['searchInput', 'categoryFilter', 'statusFilter', 'priorityFilter', 'sortSelect', 'showExplanationToggle'].forEach(
      function (id) {
        var el = document.getElementById(id);
        var evt = id === 'searchInput' ? 'input' : 'change';
        el.addEventListener(evt, function () {
          currentPage = 1;
          renderTable();
        });
      }
    );

    document.getElementById('resetFiltersBtn').addEventListener('click', function () {
      document.getElementById('searchInput').value = '';
      document.getElementById('categoryFilter').value = 'All';
      document.getElementById('statusFilter').value = 'All';
      document.getElementById('priorityFilter').value = 'All';
      document.getElementById('sortSelect').value = 'priority_desc';
      currentPage = 1;
      renderTable();
    });

    loadComplaints();
  });
})(window);
