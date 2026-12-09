(function (global) {
  'use strict';

  var enrichedEquipment = [];
  var detailModal = null;
  var registerModal = null;
  var activeModalEquipment = null;

  function populateLabFilter(items) {
    var select = document.getElementById('labFilter');
    var labs = [];
    items.forEach(function (item) {
      if (item.labNumber && labs.indexOf(item.labNumber) === -1) {
        labs.push(item.labNumber);
      }
    });
    labs.sort();
    select.innerHTML =
      '<option value="All">All Labs</option>' +
      labs
        .map(function (lab) {
          var safe = global.LabSentryUI.escapeHtml(lab);
          return '<option value="' + safe + '">' + safe + '</option>';
        })
        .join('');
  }

  function openEquipmentModal(equipmentId) {
    var record = enrichedEquipment.find(function (r) {
      return r.equipment.equipmentId === equipmentId;
    });
    if (!record) return;

    var ui = global.LabSentryUI;
    var eq = record.equipment;
    var f = record.failure;
    var rec = record.recommendation;
    activeModalEquipment = eq;

    var toggleBtn = document.getElementById('eqToggleActiveBtn');
    if (toggleBtn) {
      if (global.LabSentryAPI.getDataMode() === 'sample') {
        toggleBtn.classList.add('d-none');
      } else {
        toggleBtn.classList.remove('d-none');
        if (eq.isActive === false) {
          toggleBtn.className = 'btn btn-outline-success btn-sm';
          toggleBtn.textContent = 'Reactivate Equipment';
        } else {
          toggleBtn.className = 'btn btn-outline-danger btn-sm';
          toggleBtn.textContent = 'Deactivate Equipment';
        }
      }
    }

    document.getElementById('eqModalTitle').textContent = eq.equipmentId + ' — ' + eq.equipmentName;
    document.getElementById('eqModalSubtitle').textContent =
      eq.labNumber + ' • QR Code: ' + (eq.qrCodeId || eq.equipmentId);

    var factorsHtml = rec.factors
      .map(function (item) {
        return '<li>' + ui.escapeHtml(item) + '</li>';
      })
      .join('');

    var historyHtml = !f.history.length
      ? '<div class="small text-muted">No genuine failure complaints recorded for this equipment.</div>'
      : f.history
          .map(function (c) {
            return (
              '<div class="border rounded p-2 mb-2 d-flex flex-wrap justify-content-between align-items-center gap-2">' +
              '<div>' +
              '<a class="fw-semibold text-decoration-none small" href="complaint-details.html?id=' +
              encodeURIComponent(c.complaintId) +
              '">' +
              ui.escapeHtml(c.complaintId) +
              '</a>' +
              '<span class="small text-muted ms-2">' +
              ui.escapeHtml(c.category) +
              ' &bull; ' +
              ui.escapeHtml(ui.formatDateTime(c.createdAt)) +
              '</span>' +
              '<div class="small">' +
              ui.escapeHtml(c.description) +
              '</div>' +
              '</div>' +
              ui.statusBadgeHtml(c.status) +
              '</div>'
            );
          })
          .join('');

    document.getElementById('eqModalBody').innerHTML =
      '<div class="row g-3 mb-3 small">' +
      '<div class="col-md-6">' +
      '<div class="p-3 border rounded bg-light h-100">' +
      '<div class="fw-bold mb-2">Asset Profile</div>' +
      '<div><strong>Type:</strong> ' + ui.escapeHtml(eq.equipmentType || 'N/A') + '</div>' +
      '<div><strong>Purchase Date:</strong> ' + ui.escapeHtml(ui.formatDate(eq.purchaseDate)) +
      (rec.ageYears !== null ? ' (' + rec.ageYears + ' yrs)' : '') + '</div>' +
      '<div><strong>Condition:</strong> ' + ui.escapeHtml(eq.condition) + '</div>' +
      '<div><strong>Previous Repairs:</strong> ' + ui.escapeHtml(String(eq.previousRepairs)) + '</div>' +
      '<div><strong>Maintenance Status:</strong> ' + ui.escapeHtml(eq.maintenanceStatus) + '</div>' +
      '<div><strong>Specs:</strong> ' + ui.escapeHtml(eq.specs || 'Not specified') + '</div>' +
      '</div></div>' +
      '<div class="col-md-6">' +
      '<div class="p-3 border rounded bg-light h-100">' +
      '<div class="fw-bold mb-2">Failure Statistics (Rolling 30 Days)</div>' +
      '<div class="mb-1"><strong>Classification:</strong> ' + ui.failureBadgeHtml(f.classification) + '</div>' +
      '<div><strong>Complaints (Last 30d):</strong> ' + f.complaintsLast30Days + '</div>' +
      '<div><strong>Total Genuine Complaints:</strong> ' + f.totalComplaints + '</div>' +
      '<div><strong>Excluded (Duplicate/Withdrawn):</strong> ' + f.excludedComplaints + '</div>' +
      '<div><strong>Most Common Category:</strong> ' + ui.escapeHtml(f.mostCommonCategory) + '</div>' +
      '<div><strong>Last Complaint Date:</strong> ' + ui.escapeHtml(ui.formatDate(f.lastComplaintDate)) + '</div>' +
      '</div></div>' +
      '</div>' +
      '<div class="p-3 border rounded mb-3">' +
      '<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">' +
      '<span class="fw-bold">Maintenance Recommendation</span>' +
      ui.recommendationBadgeHtml(rec.recommendation) +
      '</div>' +
      '<p class="small mb-2">' + ui.escapeHtml(rec.explanation) + '</p>' +
      '<ul class="small mb-2 ps-3">' + factorsHtml + '</ul>' +
      '<div class="small text-muted">' +
      '<strong>Estimated Repair Cost:</strong> ' + ui.escapeHtml(ui.formatCurrency(rec.repairCost)) +
      ' &bull; <strong>Estimated Replacement Cost:</strong> ' + ui.escapeHtml(ui.formatCurrency(rec.replacementCost)) +
      '</div>' +
      '</div>' +
      '<div>' +
      '<div class="fw-bold small mb-2">Complete Genuine Complaint History (' + f.history.length + ')</div>' +
      historyHtml +
      '</div>';

    if (detailModal) {
      detailModal.show();
    }
  }

  function renderTable() {
    var search = document.getElementById('eqSearchInput').value.trim().toLowerCase();
    var lab = document.getElementById('labFilter').value;
    var failure = document.getElementById('failureFilter').value;
    var ui = global.LabSentryUI;

    var filtered = enrichedEquipment.filter(function (row) {
      if (lab !== 'All' && row.equipment.labNumber !== lab) return false;
      if (failure !== 'All' && row.failure.classification !== failure) return false;
      if (search) {
        var hay = [row.equipment.equipmentId, row.equipment.equipmentName, row.equipment.labNumber]
          .join(' ')
          .toLowerCase();
        if (hay.indexOf(search) === -1) return false;
      }
      return true;
    });

    document.getElementById('eqCountText').textContent =
      'Showing ' + filtered.length + ' of ' + enrichedEquipment.length + ' registered equipment item(s)';

    var wrap = document.getElementById('equipmentTableWrap');
    if (!filtered.length) {
      wrap.innerHTML =
        '<div class="text-center py-5 text-muted">No equipment matches your filter criteria.</div>';
      return;
    }

    var rowsHtml = filtered
      .map(function (r) {
        var eq = r.equipment;
        var f = r.failure;
        var rec = r.recommendation;
        var inactiveBadge =
          eq.isActive === false
            ? ' <span class="badge text-bg-secondary">Inactive</span>'
            : '';
        return (
          '<tr>' +
          '<td><code>' + ui.escapeHtml(eq.equipmentId) + '</code>' + inactiveBadge + '</td>' +
          '<td><div class="fw-semibold">' + ui.escapeHtml(eq.equipmentName) + '</div>' +
          '<small class="text-muted">' + ui.escapeHtml(eq.equipmentType || '') + '</small></td>' +
          '<td>' + ui.escapeHtml(eq.labNumber) + '</td>' +
          '<td class="small">' + ui.escapeHtml(ui.formatDate(eq.purchaseDate)) + '</td>' +
          '<td>' + ui.escapeHtml(eq.condition) + '</td>' +
          '<td><strong>' + f.totalComplaints + '</strong> <small class="text-muted">(' + f.complaintsLast30Days + ' in 30d)</small></td>' +
          '<td>' + ui.escapeHtml(String(eq.previousRepairs)) + '</td>' +
          '<td>' + ui.failureBadgeHtml(f.classification) + '</td>' +
          '<td>' + ui.recommendationBadgeHtml(rec.recommendation) + '</td>' +
          '<td class="text-end">' +
          '<button type="button" class="btn btn-sm btn-outline-primary view-eq-btn" data-eq-id="' +
          ui.escapeHtml(eq.equipmentId) +
          '">Inspect</button>' +
          '</td>' +
          '</tr>'
        );
      })
      .join('');

    wrap.innerHTML =
      '<table class="table table-hover align-middle ls-table mb-0">' +
      '<thead><tr>' +
      '<th>Equipment ID</th>' +
      '<th>Name</th>' +
      '<th>Lab</th>' +
      '<th>Purchase Date</th>' +
      '<th>Condition</th>' +
      '<th>Complaints</th>' +
      '<th>Repairs</th>' +
      '<th>Failure Status</th>' +
      '<th>Recommendation</th>' +
      '<th class="text-end">Details</th>' +
      '</tr></thead>' +
      '<tbody>' +
      rowsHtml +
      '</tbody></table>';

    wrap.querySelectorAll('.view-eq-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openEquipmentModal(btn.getAttribute('data-eq-id'));
      });
    });
  }

  function loadEquipmentPage() {
    var errBanner = document.getElementById('equipmentErrorBanner');
    errBanner.innerHTML = '';

    Promise.all([global.LabSentryAPI.getEquipment(), global.LabSentryAPI.getComplaints()])
      .then(function (results) {
        var equipmentList = results[0].items;
        var complaints = results[1].items;

        var failureList = global.LabSentryFailureDetection.analyzeEquipmentFailures(
          complaints,
          equipmentList,
          global.LabSentryConfig.FAILURE_WINDOW_DAYS
        );

        var failureMap = {};
        failureList.forEach(function (f) {
          failureMap[f.equipmentId] = f;
        });

        enrichedEquipment = equipmentList.map(function (eq) {
          var f = failureMap[eq.equipmentId] || global.LabSentryFailureDetection.analyzeSingleEquipment(eq.equipmentId, complaints);
          var rec = global.LabSentryMaintenanceRecommendation.evaluateEquipment(eq, f);
          return {
            equipment: eq,
            failure: f,
            recommendation: rec
          };
        });

        populateLabFilter(equipmentList);
        global.LabSentryUI.populateNotifications(complaints, equipmentList);
        renderTable();

        var requestedId = new URLSearchParams(global.location.search).get('id');
        if (requestedId) {
          openEquipmentModal(requestedId);
        }
      })
      .catch(function (err) {
        errBanner.innerHTML =
          '<div class="alert alert-danger d-flex justify-content-between align-items-center" role="alert">' +
          '<div><strong>Failed to load equipment:</strong> ' +
          global.LabSentryUI.escapeHtml(err.message) +
          '</div>' +
          '<button class="btn btn-sm btn-outline-danger" id="retryEqBtn">Retry</button>' +
          '</div>';
        var retry = document.getElementById('retryEqBtn');
        if (retry) retry.addEventListener('click', loadEquipmentPage);
      });
  }

  document.addEventListener('DOMContentLoaded', function () {
    var user = global.LabSentryUI.initLayout({
      activeNav: 'equipment',
      pageTitle: 'Equipment Management'
    });
    if (!user) return;

    var modalEl = document.getElementById('equipmentDetailModal');
    if (modalEl && global.bootstrap && global.bootstrap.Modal) {
      detailModal = new global.bootstrap.Modal(modalEl);
    }

    var regModalEl = document.getElementById('registerEquipmentModal');
    if (regModalEl && global.bootstrap && global.bootstrap.Modal) {
      registerModal = new global.bootstrap.Modal(regModalEl);
    }

    var openRegBtn = document.getElementById('openRegisterEqBtn');
    if (openRegBtn) {
      if (global.LabSentryAPI.getDataMode() === 'sample') {
        openRegBtn.classList.add('d-none');
      }
      openRegBtn.addEventListener('click', function () {
        document.getElementById('regEqError').classList.add('d-none');
        document.getElementById('registerEquipmentForm').reset();
        if (registerModal) registerModal.show();
      });
    }

    var regForm = document.getElementById('registerEquipmentForm');
    if (regForm) {
      regForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var errBox = document.getElementById('regEqError');
        errBox.classList.add('d-none');
        var submitBtn = document.getElementById('regEqSubmitBtn');
        submitBtn.disabled = true;

        global.LabSentryAPI.createEquipment({
          equipmentId: document.getElementById('regEqId').value.trim(),
          equipmentName: document.getElementById('regEqName').value.trim(),
          labNumber: document.getElementById('regEqLab').value.trim(),
          equipmentType: document.getElementById('regEqType').value.trim()
        })
          .then(function () {
            if (registerModal) registerModal.hide();
            global.LabSentryUI.showToast('Equipment registered successfully.', 'success');
            loadEquipmentPage();
          })
          .catch(function (err) {
            errBox.textContent = err.message || 'Failed to register equipment.';
            errBox.classList.remove('d-none');
          })
          .finally(function () {
            submitBtn.disabled = false;
          });
      });
    }

    var toggleActiveBtn = document.getElementById('eqToggleActiveBtn');
    if (toggleActiveBtn) {
      toggleActiveBtn.addEventListener('click', function () {
        if (!activeModalEquipment) return;
        var nextActive = activeModalEquipment.isActive === false;
        if (!nextActive) {
          var ok = global.confirm(
            'Deactivate "' +
              activeModalEquipment.equipmentId +
              '"? Students will no longer be able to submit new complaints for it, while historical complaints remain visible.'
          );
          if (!ok) return;
        }
        toggleActiveBtn.disabled = true;
        global.LabSentryAPI.updateEquipment(activeModalEquipment.equipmentId, {
          isActive: nextActive
        })
          .then(function () {
            if (detailModal) detailModal.hide();
            global.LabSentryUI.showToast(
              activeModalEquipment.equipmentId + (nextActive ? ' reactivated.' : ' deactivated.'),
              'success'
            );
            loadEquipmentPage();
          })
          .catch(function (err) {
            global.LabSentryUI.showToast('Update failed: ' + err.message, 'danger');
          })
          .finally(function () {
            toggleActiveBtn.disabled = false;
          });
      });
    }

    ['eqSearchInput', 'labFilter', 'failureFilter'].forEach(function (id) {
      var el = document.getElementById(id);
      el.addEventListener(id === 'eqSearchInput' ? 'input' : 'change', renderTable);
    });

    document.getElementById('eqResetBtn').addEventListener('click', function () {
      document.getElementById('eqSearchInput').value = '';
      document.getElementById('labFilter').value = 'All';
      document.getElementById('failureFilter').value = 'All';
      renderTable();
    });

    loadEquipmentPage();
  });
})(window);
