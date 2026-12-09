(function (global) {
  'use strict';

  var currentComplaint = null;
  var pendingPayload = null;
  var confirmModal = null;

  function getComplaintIdFromUrl() {
    var params = new URLSearchParams(global.location.search);
    return params.get('id');
  }

  function renderPriorityBlock(factorOverrides) {
    if (!currentComplaint) return;
    var ui = global.LabSentryUI;
    var p;
    if (factorOverrides) {
      var previewInput = Object.assign({}, currentComplaint, factorOverrides);
      p = global.LabSentryPriorityEngine.calculatePriority(previewInput);
    } else {
      p = global.LabSentryPriorityEngine.resolveComplaintPriority(currentComplaint);
    }

    var ring = document.getElementById('priorityScoreRing');
    ring.className = 'ls-score-ring ' + (p.level === 'High' ? 'ring-high' : p.level === 'Medium' ? 'ring-medium' : 'ring-low');
    document.getElementById('priorityScoreValue').textContent = String(p.score);
    document.getElementById('priorityExplanationText').textContent = p.explanation;

    var overrideSel = document.getElementById('overridePrioritySelect');
    if (overrideSel && !factorOverrides) {
      overrideSel.value = p.level;
    }

    document.getElementById('priorityFactorList').innerHTML = p.breakdown
      .map(function (b) {
        return (
          '<span class="badge text-bg-light border text-dark">' +
          ui.escapeHtml(b.factor) +
          ': <strong>+' +
          b.points +
          '</strong></span>'
        );
      })
      .join('');

    var safetyBanner = document.getElementById('safetyAlertDetailBanner');
    if (p.safetyAlert && currentComplaint.status !== 'Resolved') {
      safetyBanner.innerHTML =
        '<div class="ls-safety-banner p-3 mb-3">' +
        '<strong class="text-danger"><i class="bi bi-exclamation-octagon-fill me-2"></i>Immediate Safety Review Required</strong>' +
        '<div class="small">This complaint is flagged with a safety concern and independently triggers an urgent review alert regardless of total score.</div>' +
        '</div>';
    } else {
      safetyBanner.innerHTML = '';
    }

    document.getElementById('detailBadges').innerHTML =
      ui.priorityBadgeHtml(p) + ' ' + ui.statusBadgeHtml(currentComplaint.status);
  }

  function renderComplaintDetails(complaint, equipment, sameEqComplaints) {
    currentComplaint = complaint;
    var ui = global.LabSentryUI;

    document.getElementById('detailComplaintId').textContent = complaint.complaintId;
    document.getElementById('detailSubmittedMeta').textContent =
      'Submitted on ' + ui.formatDateTime(complaint.createdAt) + ' • Equipment: ' + complaint.equipmentId;
    document.getElementById('detailDescription').textContent = complaint.description;
    document.getElementById('detailCategory').textContent = complaint.category;
    document.getElementById('detailSeverity').textContent = complaint.severity;
    document.getElementById('detailSubmittedBy').textContent = complaint.submittedBy || 'Anonymous Student';

    var imgWrap = document.getElementById('detailImageWrap');
    var imgEl = document.getElementById('detailImage');
    var mode = global.LabSentryAPI.getDataMode();
    if (complaint.imageUrl && ui.isSafeImageUrl(complaint.imageUrl, mode)) {
      imgEl.src = complaint.imageUrl;
      imgWrap.classList.remove('d-none');
    } else {
      imgEl.removeAttribute('src');
      imgWrap.classList.add('d-none');
    }

    // Priority controls
    document.getElementById('recalcSeverity').value = complaint.severity || 'Minor';
    document.getElementById('recalcSafety').checked = Boolean(complaint.safetyConcern);
    document.getElementById('recalcMultiUsers').checked = Boolean(complaint.multipleUsersAffected);
    document.getElementById('recalcUnavailable').checked = Boolean(complaint.equipmentUnavailable);
    renderPriorityBlock();

    // Status form
    document.getElementById('statusSelect').value = complaint.status || 'Pending';

    // Equipment summary
    var eqBody = document.getElementById('equipmentSummaryBody');
    document.getElementById('viewEquipmentLink').href =
      'equipment.html?id=' + encodeURIComponent(complaint.equipmentId);
    if (equipment) {
      eqBody.innerHTML =
        '<div class="mb-2"><span class="text-muted">Equipment ID:</span> <code>' +
        ui.escapeHtml(equipment.equipmentId) +
        '</code></div>' +
        '<div class="mb-2"><span class="text-muted">Name:</span> <strong>' +
        ui.escapeHtml(equipment.equipmentName) +
        '</strong></div>' +
        '<div class="mb-2"><span class="text-muted">Lab:</span> ' +
        ui.escapeHtml(equipment.labNumber) +
        '</div>' +
        '<div class="mb-2"><span class="text-muted">Condition:</span> ' +
        ui.escapeHtml(equipment.condition) +
        '</div>' +
        '<div class="mb-2"><span class="text-muted">Previous Repairs:</span> ' +
        ui.escapeHtml(String(equipment.previousRepairs || 0)) +
        '</div>' +
        '<div class="mb-0"><span class="text-muted">Specs:</span> ' +
        ui.escapeHtml(equipment.specs || 'Not specified') +
        '</div>';
    } else {
      eqBody.innerHTML =
        '<div class="text-muted">Equipment record for <code>' +
        ui.escapeHtml(complaint.equipmentId) +
        '</code> is not yet registered in equipment inventory.</div>';
    }

    // Previous complaints on same equipment
    var historyEl = document.getElementById('sameEquipmentHistory');
    var others = (sameEqComplaints || []).filter(function (c) {
      return c.complaintId !== complaint.complaintId;
    });
    if (!others.length) {
      historyEl.innerHTML = '<div class="small text-muted">No previous complaints recorded for this equipment.</div>';
    } else {
      historyEl.innerHTML = others
        .map(function (h) {
          return (
            '<div class="border rounded p-2 mb-2 d-flex flex-wrap justify-content-between align-items-center gap-2">' +
            '<div>' +
            '<a class="fw-semibold text-decoration-none small" href="complaint-details.html?id=' +
            encodeURIComponent(h.complaintId) +
            '">' +
            ui.escapeHtml(h.complaintId) +
            '</a>' +
            '<span class="small text-muted ms-2">' +
            ui.escapeHtml(h.category) +
            ' &bull; ' +
            ui.escapeHtml(ui.formatDate(h.createdAt)) +
            '</span>' +
            '<div class="small text-muted">' +
            ui.escapeHtml(h.description) +
            '</div>' +
            '</div>' +
            ui.statusBadgeHtml(h.status) +
            '</div>'
          );
        })
        .join('');
    }

    // Notes timeline
    var notesEl = document.getElementById('notesTimeline');
    var notes = Array.isArray(complaint.maintenanceNotes) ? complaint.maintenanceNotes : [];
    if (!notes.length) {
      notesEl.innerHTML = '<div class="small text-muted">No repair or maintenance notes added yet.</div>';
    } else {
      notesEl.innerHTML = notes
        .map(function (n) {
          return (
            '<div class="ls-note-item mb-2">' +
            '<div class="small">' +
            ui.escapeHtml(n.note) +
            '</div>' +
            '<div class="text-muted mt-1" style="font-size:0.75rem;">' +
            ui.escapeHtml(n.addedBy || 'Lab Admin') +
            ' &bull; ' +
            ui.escapeHtml(ui.formatDateTime(n.createdAt)) +
            '</div>' +
            '</div>'
          );
        })
        .join('');
    }

    document.getElementById('detailsLoading').classList.add('d-none');
    document.getElementById('detailsContent').classList.remove('d-none');
  }

  function loadPage() {
    var id = getComplaintIdFromUrl();
    var errBanner = document.getElementById('detailsErrorBanner');
    errBanner.innerHTML = '';

    if (!id) {
      document.getElementById('detailsLoading').classList.add('d-none');
      errBanner.innerHTML =
        '<div class="alert alert-warning">No Complaint ID specified in URL. Select a complaint from <a href="complaints.html">All Complaints</a>.</div>';
      return;
    }

    global.LabSentryAPI.getComplaintById(id)
      .then(function (compRes) {
        var complaint = compRes.item;
        return Promise.all([
          Promise.resolve(complaint),
          global.LabSentryAPI.getEquipmentById(complaint.equipmentId).catch(function () {
            return { item: null };
          }),
          global.LabSentryAPI.getEquipmentComplaints(complaint.equipmentId).catch(function () {
            return { items: [] };
          }),
          global.LabSentryAPI.getComplaints().catch(function () {
            return { items: [] };
          })
        ]);
      })
      .then(function (results) {
        var complaint = results[0];
        var eq = results[1].item;
        var sameEq = results[2].items;
        var allComplaints = results[3].items;

        renderComplaintDetails(complaint, eq, sameEq);
        global.LabSentryUI.populateNotifications(allComplaints, eq ? [eq] : []);
      })
      .catch(function (err) {
        document.getElementById('detailsLoading').classList.add('d-none');
        errBanner.innerHTML =
          '<div class="alert alert-danger" role="alert"><strong>Error:</strong> ' +
          global.LabSentryUI.escapeHtml(err.message) +
          '</div>';
      });
  }

  function executeConfirmedSave() {
    if (!currentComplaint || !pendingPayload) return;
    var saveBtn = document.getElementById('confirmSaveBtn');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';

    global.LabSentryAPI.updateComplaintStatus(currentComplaint.complaintId, pendingPayload)
      .then(function (res) {
        if (confirmModal) confirmModal.hide();
        document.getElementById('repairNoteInput').value = '';
        global.LabSentryUI.showToast('Complaint updated successfully.', 'success');
        return Promise.all([
          Promise.resolve(res.item),
          global.LabSentryAPI.getEquipmentById(res.item.equipmentId).catch(function () {
            return { item: null };
          }),
          global.LabSentryAPI.getEquipmentComplaints(res.item.equipmentId).catch(function () {
            return { items: [] };
          })
        ]).then(function (r) {
          renderComplaintDetails(r[0], r[1].item, r[2].items);
        });
      })
      .catch(function (err) {
        if (confirmModal) confirmModal.hide();
        // Do NOT mutate UI permanently on failure; restore controls to currentComplaint state
        document.getElementById('statusSelect').value = currentComplaint.status;
        global.LabSentryUI.showToast('Update failed: ' + err.message, 'danger');
      })
      .finally(function () {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Confirm Update';
        pendingPayload = null;
      });
  }

  document.addEventListener('DOMContentLoaded', function () {
    var user = global.LabSentryUI.initLayout({
      activeNav: 'complaints',
      pageTitle: 'Complaint Details'
    });
    if (!user) return;

    var modalEl = document.getElementById('confirmStatusModal');
    if (modalEl && global.bootstrap && global.bootstrap.Modal) {
      confirmModal = new global.bootstrap.Modal(modalEl);
    }

    // Live priority recalculation preview
    ['recalcSeverity', 'recalcSafety', 'recalcMultiUsers', 'recalcUnavailable'].forEach(function (id) {
      document.getElementById(id).addEventListener('change', function () {
        renderPriorityBlock({
          severity: document.getElementById('recalcSeverity').value,
          safetyConcern: document.getElementById('recalcSafety').checked,
          multipleUsersAffected: document.getElementById('recalcMultiUsers').checked,
          equipmentUnavailable: document.getElementById('recalcUnavailable').checked
        });
      });
    });

    document.getElementById('statusUpdateForm').addEventListener('submit', function (e) {
      e.preventDefault();
      if (!currentComplaint) return;

      var nextStatus = document.getElementById('statusSelect').value;
      var note = document.getElementById('repairNoteInput').value.trim();

      pendingPayload = {
        status: nextStatus,
        note: note,
        severity: document.getElementById('recalcSeverity').value,
        safetyConcern: document.getElementById('recalcSafety').checked,
        multipleUsersAffected: document.getElementById('recalcMultiUsers').checked,
        equipmentUnavailable: document.getElementById('recalcUnavailable').checked
      };

      var ui = global.LabSentryUI;
      document.getElementById('confirmModalBody').innerHTML =
        'You are about to update <strong>' +
        ui.escapeHtml(currentComplaint.complaintId) +
        '</strong> from <strong>' +
        ui.escapeHtml(currentComplaint.status) +
        '</strong> to <strong>' +
        ui.escapeHtml(nextStatus) +
        '</strong>.' +
        (note ? '<div class="mt-2 p-2 bg-light rounded border">Note: ' + ui.escapeHtml(note) + '</div>' : '');

      if (confirmModal) {
        confirmModal.show();
      } else {
        executeConfirmedSave();
      }
    });

    document.getElementById('confirmSaveBtn').addEventListener('click', executeConfirmedSave);

    var overrideBtn = document.getElementById('overridePriorityBtn');
    var overrideWrap = document.getElementById('manualPriorityOverrideWrap');
    if (overrideWrap && global.LabSentryAPI.getDataMode() === 'sample') {
      overrideWrap.classList.add('d-none');
    }
    if (overrideBtn) {
      overrideBtn.addEventListener('click', function () {
        if (!currentComplaint) return;
        var nextPriority = document.getElementById('overridePrioritySelect').value;
        overrideBtn.disabled = true;
        global.LabSentryAPI.updateComplaintPriority(currentComplaint.complaintId, {
          priority: nextPriority
        })
          .then(function (res) {
            currentComplaint = res.item;
            renderPriorityBlock();
            global.LabSentryUI.showToast('Priority manually overridden to ' + nextPriority + '.', 'success');
          })
          .catch(function (err) {
            global.LabSentryUI.showToast('Failed to override priority: ' + err.message, 'danger');
          })
          .finally(function () {
            overrideBtn.disabled = false;
          });
      });
    }

    loadPage();
  });
})(window);
