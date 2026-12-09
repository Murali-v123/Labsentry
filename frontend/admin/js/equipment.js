(function (global) {
  'use strict';

  var enrichedEquipment = [];
  var detailModal = null;
  var registerModal = null;
  var qrPreviewModal = null;
  var activeModalEquipment = null;
  var activeQrEquipment = null;

  function getConfiguredStudentBaseUrl() {
    var input = document.getElementById('qrStudentBaseUrlInput');
    var raw = input && input.value ? input.value.trim() : '';
    return global.LabSentryQR.normalizeBaseUrl(raw);
  }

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

  function openQrModal(equipment, successMessage) {
    if (!equipment) return;
    activeQrEquipment = equipment;
    var baseUrl = getConfiguredStudentBaseUrl();
    var targetUrl = global.LabSentryQR.buildQrUrl(equipment.equipmentId, baseUrl);
    var isSample = global.LabSentryAPI.getDataMode() === 'sample';

    document.getElementById('qrPreviewModalTitle').textContent = 'QR Code — ' + equipment.equipmentId;
    document.getElementById('qrPreviewSubtitle').textContent = equipment.equipmentName || '';
    document.getElementById('qrPreviewEqId').textContent = equipment.equipmentId;
    document.getElementById('qrPreviewEqName').textContent = equipment.equipmentName || '';
    document.getElementById('qrPreviewEqMeta').textContent =
      (equipment.labNumber || '') + ' • ' + (equipment.equipmentType || 'N/A');
    document.getElementById('qrPreviewTargetUrl').textContent = targetUrl;

    var successEl = document.getElementById('qrPreviewSuccessAlert');
    if (successMessage) {
      successEl.textContent = successMessage;
      successEl.classList.remove('d-none');
    } else {
      successEl.classList.add('d-none');
    }

    var statusBadge = document.getElementById('qrPreviewStatusBadge');
    var isActive = equipment.isActive !== false;
    statusBadge.className = isActive ? 'badge text-bg-success' : 'badge text-bg-secondary';
    statusBadge.textContent = isActive ? 'QR Active' : 'QR Inactive';

    var versionBadge = document.getElementById('qrPreviewVersionBadge');
    versionBadge.textContent = 'v' + String(equipment.qrVersion || 1);

    var regenBtn = document.getElementById('qrRegenerateBtn');
    var toggleBtn = document.getElementById('qrToggleActiveBtn');
    if (isSample) {
      regenBtn.classList.add('d-none');
      toggleBtn.classList.add('d-none');
    } else {
      regenBtn.classList.remove('d-none');
      toggleBtn.classList.remove('d-none');
      toggleBtn.className = isActive
        ? 'btn btn-outline-danger btn-sm'
        : 'btn btn-outline-success btn-sm';
      toggleBtn.textContent = isActive ? 'Deactivate QR' : 'Reactivate QR';
    }

    var imgEl = document.getElementById('qrPreviewImage');
    global.LabSentryQR.renderQrDataUrl(targetUrl, equipment.qrDataUrl)
      .then(function (dataUrl) {
        imgEl.src = dataUrl;
      })
      .catch(function () {
        imgEl.removeAttribute('src');
      });

    if (qrPreviewModal) {
      qrPreviewModal.show();
    }
  }

  function toggleEquipmentActiveState(eq, onComplete) {
    if (!eq) return;
    var nextActive = eq.isActive === false;
    if (!nextActive) {
      var ok = global.confirm(
        'Deactivate "' +
          eq.equipmentId +
          '"? Students will no longer be able to submit new complaints through its QR code, while historical complaints remain preserved.'
      );
      if (!ok) return;
    }

    global.LabSentryAPI.updateEquipment(eq.equipmentId, { isActive: nextActive })
      .then(function (res) {
        global.LabSentryUI.showToast(
          eq.equipmentId + (nextActive ? ' reactivated.' : ' deactivated.'),
          'success'
        );
        if (typeof onComplete === 'function') onComplete(res.item);
        loadEquipmentPage();
      })
      .catch(function (err) {
        global.LabSentryUI.showToast('Update failed: ' + err.message, 'danger');
      });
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
          toggleBtn.textContent = 'Reactivate QR / Equipment';
        } else {
          toggleBtn.className = 'btn btn-outline-danger btn-sm';
          toggleBtn.textContent = 'Deactivate QR / Equipment';
        }
      }
    }

    document.getElementById('eqModalTitle').textContent = eq.equipmentId + ' — ' + eq.equipmentName;
    document.getElementById('eqModalSubtitle').textContent =
      eq.labNumber + ' • QR Code: ' + (eq.qrCodeId || 'QR-' + eq.equipmentId);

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
      '<div><strong>Serial Number:</strong> ' + ui.escapeHtml(eq.serialNumber || 'N/A') + '</div>' +
      '<div><strong>Purchase Date:</strong> ' + ui.escapeHtml(ui.formatDate(eq.purchaseDate)) +
      (rec.ageYears !== null ? ' (' + rec.ageYears + ' yrs)' : '') + '</div>' +
      '<div><strong>Condition:</strong> ' + ui.escapeHtml(eq.condition) + '</div>' +
      '<div><strong>Previous Repairs:</strong> ' + ui.escapeHtml(String(eq.previousRepairs)) + '</div>' +
      '<div><strong>Maintenance Status:</strong> ' + ui.escapeHtml(eq.maintenanceStatus) + '</div>' +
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
        var isActive = eq.isActive !== false;
        var qrStatusBadge = isActive
          ? '<span class="badge text-bg-success">Active</span>'
          : '<span class="badge text-bg-secondary">Inactive</span>';

        return (
          '<tr>' +
          '<td><code>' + ui.escapeHtml(eq.equipmentId) + '</code></td>' +
          '<td><div class="fw-semibold">' + ui.escapeHtml(eq.equipmentName) + '</div>' +
          '<small class="text-muted">' + ui.escapeHtml(eq.equipmentType || '') + '</small></td>' +
          '<td>' + ui.escapeHtml(eq.labNumber) + '</td>' +
          '<td><div class="d-flex align-items-center gap-2">' +
          '<img class="ls-qr-thumb border rounded bg-white" data-qr-thumb="' + ui.escapeHtml(eq.equipmentId) + '" width="38" height="38" alt="QR">' +
          '<div>' + qrStatusBadge + '<div class="text-muted" style="font-size:0.7rem;">v' + String(eq.qrVersion || 1) + '</div></div>' +
          '</div></td>' +
          '<td><strong>' + f.totalComplaints + '</strong> <small class="text-muted">(' + f.complaintsLast30Days + ' in 30d)</small></td>' +
          '<td>' + ui.failureBadgeHtml(f.classification) + '</td>' +
          '<td>' + ui.recommendationBadgeHtml(rec.recommendation) + '</td>' +
          '<td class="text-end text-nowrap">' +
          '<button type="button" class="btn btn-sm btn-outline-dark me-1 view-qr-btn" data-eq-id="' +
          ui.escapeHtml(eq.equipmentId) +
          '"><i class="bi bi-qr-code me-1"></i>QR</button>' +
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
      '<th>Name &amp; Type</th>' +
      '<th>Lab Name</th>' +
      '<th>QR Preview &amp; Status</th>' +
      '<th>Complaints</th>' +
      '<th>Failure Status</th>' +
      '<th>Recommendation</th>' +
      '<th class="text-end">Actions</th>' +
      '</tr></thead>' +
      '<tbody>' +
      rowsHtml +
      '</tbody></table>';

    var baseUrl = getConfiguredStudentBaseUrl();
    wrap.querySelectorAll('img[data-qr-thumb]').forEach(function (img) {
      var eqId = img.getAttribute('data-qr-thumb');
      var url = global.LabSentryQR.buildQrUrl(eqId, baseUrl);
      global.LabSentryQR.renderQrDataUrl(url).then(function (dataUrl) {
        img.src = dataUrl;
      }).catch(function () {});
    });

    wrap.querySelectorAll('.view-qr-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-eq-id');
        var found = enrichedEquipment.find(function (r) {
          return r.equipment.equipmentId === id;
        });
        if (found) openQrModal(found.equipment);
      });
    });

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

        var urlInput = document.getElementById('qrStudentBaseUrlInput');
        if (urlInput && !urlInput.dataset.userEdited) {
          var firstWithUrl = equipmentList.find(function (e) {
            return e.qrTargetUrl;
          });
          if (firstWithUrl) {
            try {
              urlInput.value = new URL(firstWithUrl.qrTargetUrl).origin;
            } catch (e) {}
          }
        }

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
      pageTitle: 'Equipment & QR Management'
    });
    if (!user) return;

    var urlInput = document.getElementById('qrStudentBaseUrlInput');
    if (urlInput) {
      urlInput.value = global.LabSentryConfig.STUDENT_BASE_URL || 'http://localhost:5500';
      urlInput.addEventListener('input', function () {
        urlInput.dataset.userEdited = '1';
        renderTable();
      });
    }

    var modalEl = document.getElementById('equipmentDetailModal');
    if (modalEl && global.bootstrap && global.bootstrap.Modal) {
      detailModal = new global.bootstrap.Modal(modalEl);
    }

    var regModalEl = document.getElementById('registerEquipmentModal');
    if (regModalEl && global.bootstrap && global.bootstrap.Modal) {
      registerModal = new global.bootstrap.Modal(regModalEl);
    }

    var qrModalEl = document.getElementById('qrPreviewModal');
    if (qrModalEl && global.bootstrap && global.bootstrap.Modal) {
      qrPreviewModal = new global.bootstrap.Modal(qrModalEl);
    }

    var openRegBtn = document.getElementById('openRegisterEqBtn');
    if (openRegBtn) {
      if (global.LabSentryAPI.getDataMode() === 'sample') {
        openRegBtn.classList.add('d-none');
      }
      openRegBtn.addEventListener('click', function () {
        document.getElementById('regEqError').classList.add('d-none');
        document.getElementById('registerEquipmentForm').reset();
        document.getElementById('regEqTypeCustomWrap').classList.add('d-none');
        if (registerModal) registerModal.show();
      });
    }

    var eqIdInput = document.getElementById('regEqId');
    if (eqIdInput) {
      eqIdInput.addEventListener('blur', function () {
        eqIdInput.value = eqIdInput.value.trim().toUpperCase();
      });
    }

    var typeSelect = document.getElementById('regEqTypeSelect');
    var customWrap = document.getElementById('regEqTypeCustomWrap');
    var customInput = document.getElementById('regEqTypeCustom');
    if (typeSelect) {
      typeSelect.addEventListener('change', function () {
        if (typeSelect.value === 'Other') {
          customWrap.classList.remove('d-none');
          customInput.required = true;
        } else {
          customWrap.classList.add('d-none');
          customInput.required = false;
          customInput.value = '';
        }
      });
    }

    var regForm = document.getElementById('registerEquipmentForm');
    if (regForm) {
      regForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var errBox = document.getElementById('regEqError');
        errBox.classList.add('d-none');

        var equipmentName = document.getElementById('regEqName').value.trim();
        var equipmentId = document.getElementById('regEqId').value.trim().toUpperCase();
        var labNumber = document.getElementById('regEqLab').value.trim();
        var selectedType = typeSelect.value;
        var equipmentType = selectedType === 'Other' ? customInput.value.trim() : selectedType;
        var serialNumber = document.getElementById('regEqSerial').value.trim();

        document.getElementById('regEqId').value = equipmentId;

        if (!equipmentName || !equipmentId || !labNumber || !equipmentType) {
          errBox.textContent = 'Please complete all required fields (Equipment Name, ID, Lab Name, and Type).';
          errBox.classList.remove('d-none');
          return;
        }

        var submitBtn = document.getElementById('regEqSubmitBtn');
        submitBtn.disabled = true;

        global.LabSentryAPI.createEquipment({
          equipmentName: equipmentName,
          equipmentId: equipmentId,
          labNumber: labNumber,
          equipmentType: equipmentType,
          serialNumber: serialNumber
        })
          .then(function (res) {
            if (registerModal) registerModal.hide();
            global.LabSentryUI.showToast('Equipment registered and QR generated.', 'success');
            loadEquipmentPage();
            openQrModal(res.item, 'Equipment "' + res.item.equipmentId + '" registered successfully! QR code is ready to preview or download.');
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
        toggleEquipmentActiveState(activeModalEquipment, function () {
          if (detailModal) detailModal.hide();
        });
      });
    }

    document.getElementById('qrDownloadPngBtn').addEventListener('click', function () {
      if (!activeQrEquipment) return;
      global.LabSentryQR.downloadPng(activeQrEquipment, getConfiguredStudentBaseUrl()).catch(function (err) {
        global.LabSentryUI.showToast(err.message, 'danger');
      });
    });

    document.getElementById('qrDownloadJpgBtn').addEventListener('click', function () {
      if (!activeQrEquipment) return;
      global.LabSentryQR.downloadJpg(activeQrEquipment, getConfiguredStudentBaseUrl()).catch(function (err) {
        global.LabSentryUI.showToast(err.message, 'danger');
      });
    });

    document.getElementById('qrDownloadPdfBtn').addEventListener('click', function () {
      if (!activeQrEquipment) return;
      global.LabSentryQR.downloadIndividualPdf(activeQrEquipment, getConfiguredStudentBaseUrl()).catch(function (err) {
        global.LabSentryUI.showToast(err.message, 'danger');
      });
    });

    document.getElementById('qrRegenerateBtn').addEventListener('click', function () {
      if (!activeQrEquipment) return;
      var btn = document.getElementById('qrRegenerateBtn');
      btn.disabled = true;
      global.LabSentryAPI.regenerateEquipmentQr(activeQrEquipment.equipmentId)
        .then(function (res) {
          global.LabSentryUI.showToast('QR regenerated (v' + res.item.qrVersion + ').', 'success');
          openQrModal(res.item, 'QR code regenerated without modifying equipment ID or complaint history.');
          loadEquipmentPage();
        })
        .catch(function (err) {
          global.LabSentryUI.showToast('Regeneration failed: ' + err.message, 'danger');
        })
        .finally(function () {
          btn.disabled = false;
        });
    });

    document.getElementById('qrToggleActiveBtn').addEventListener('click', function () {
      toggleEquipmentActiveState(activeQrEquipment, function (updated) {
        openQrModal(updated);
      });
    });

    document.getElementById('downloadBulkQrPdfBtn').addEventListener('click', function () {
      var list = enrichedEquipment.map(function (r) {
        return r.equipment;
      });
      global.LabSentryQR.downloadBulkPdf(list, getConfiguredStudentBaseUrl())
        .then(function (count) {
          global.LabSentryUI.showToast('Exported ' + count + ' active QR code(s) to PDF.', 'success');
        })
        .catch(function (err) {
          global.LabSentryUI.showToast(err.message, 'warning');
        });
    });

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
