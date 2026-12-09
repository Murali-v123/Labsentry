/**
 * LabSentry Member 1 - Student Complaint Form Logic
 *
 * Responsibilities:
 * 1. Automatic Equipment ID detection via URLSearchParams + live API lookup
 * 2. Accessible frontend validation (after interaction & on submit)
 * 3. JSON submission to Member 2's backend API
 * 4. Redirect to success.html ONLY on verified HTTP 2xx backend response
 */

(function () {
  'use strict';

  const DEFAULT_CONFIG = {
    API_BASE_URL: 'http://localhost:5000',
    COMPLAINT_API_URL: 'http://localhost:5000/api/complaints',
    EQUIPMENT_API_URL: 'http://localhost:5000/api/equipment',
    COMPLAINT_CATEGORIES: ['Hardware', 'Software', 'Network', 'Electrical', 'Other'],
    COMPLAINT_SEVERITIES: ['Critical', 'Moderate', 'Minor'],
    REQUEST_TIMEOUT_MS: 15000,
  };

  const runtimeData = window.LABSENTRY_DATA || {};
  const config = Object.assign({}, DEFAULT_CONFIG, runtimeData.config || {});
  const EQUIPMENT_ID_PATTERN = /^[A-Z0-9][A-Z0-9_-]{2,39}$/;
  const ROLL_NUMBER_PATTERN = /^[A-Za-z0-9/-]{2,30}$/;

  const form = document.getElementById('complaint-form');
  if (!form) return;

  const equipmentIdInput = document.getElementById('equipmentId');
  const rollNumberInput = document.getElementById('rollNumber');
  const categorySelect = document.getElementById('category');
  const severitySelect = document.getElementById('severity');
  const safetyCheckbox = document.getElementById('safetyConcern');
  const multiUsersCheckbox = document.getElementById('multipleUsersAffected');
  const unavailableCheckbox = document.getElementById('equipmentUnavailable');
  const descriptionInput = document.getElementById('description');
  const descriptionCounter = document.getElementById('description-counter');

  const equipmentAlert = document.getElementById('equipment-alert');
  const equipmentAlertTitle = document.getElementById('equipment-alert-title');
  const equipmentAlertMessage = document.getElementById('equipment-alert-message');
  const equipmentRetryWrap = document.getElementById('equipment-retry-wrap');
  const equipmentRetryBtn = document.getElementById('equipment-retry-btn');

  const equipmentBanner = document.getElementById('equipment-banner');
  const detectedComputerName = document.getElementById('detected-computer-name');
  const detectedLabName = document.getElementById('detected-lab-name');
  const detectedEquipmentBadge = document.getElementById('detected-equipment-badge');

  const formStatusAlert = document.getElementById('form-status-alert');
  const formStatusTitle = document.getElementById('form-status-title');
  const formStatusMessage = document.getElementById('form-status-message');

  const submitBtn = document.getElementById('submit-btn');
  const submitSpinner = document.getElementById('submit-spinner');
  const submitBtnText = document.getElementById('submit-btn-text');

  let verifiedEquipmentId = '';
  let isEquipmentValid = false;
  let isSubmitting = false;

  const announcer = document.createElement('div');
  announcer.setAttribute('aria-live', 'polite');
  announcer.className = 'visually-hidden';
  document.body.appendChild(announcer);
  let announceTimer = null;

  function announceMessage(message) {
    clearTimeout(announceTimer);
    announcer.textContent = '';
    announceTimer = setTimeout(() => {
      announcer.textContent = message;
    }, 300);
  }

  function linkError(control, shown) {
    const errorId = control.dataset.error;
    if (!errorId) return;
    const ids = (control.getAttribute('aria-describedby') || '')
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) {
      control.setAttribute('aria-describedby', ids.join(' '));
    } else {
      control.removeAttribute('aria-describedby');
    }
  }

  function setFieldError(control, errorMessage) {
    const errorEl = control.dataset.error ? document.getElementById(control.dataset.error) : null;
    const errorTextEl = errorEl ? errorEl.querySelector('span:last-child') : null;

    if (errorMessage) {
      if (control.setCustomValidity) {
        control.setCustomValidity(errorMessage);
      }
      control.classList.add('is-invalid', 'user-invalid-fallback');
      control.classList.remove('user-valid-fallback');
      control.setAttribute('aria-invalid', 'true');
      linkError(control, true);
      if (errorTextEl) errorTextEl.textContent = errorMessage;
      if (errorEl) errorEl.classList.add('is-visible');
      return false;
    }

    if (control.setCustomValidity) {
      control.setCustomValidity('');
    }
    control.classList.remove('is-invalid', 'user-invalid-fallback');
    if (control !== equipmentIdInput && control.value && control.value.trim()) {
      control.classList.add('user-valid-fallback');
    } else {
      control.classList.remove('user-valid-fallback');
    }
    control.setAttribute('aria-invalid', 'false');
    linkError(control, false);
    if (errorEl) errorEl.classList.remove('is-visible');
    return true;
  }

  function showEquipmentError(title, message, allowRetry) {
    verifiedEquipmentId = '';
    isEquipmentValid = false;
    equipmentBanner.hidden = true;
    equipmentAlertTitle.textContent = title;
    equipmentAlertMessage.textContent = message;
    equipmentRetryWrap.hidden = !allowRetry;
    equipmentAlert.hidden = false;
    submitBtn.disabled = true;
    setFieldError(equipmentIdInput, title);
  }

  async function detectEquipmentFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const rawId = params.get('equipmentId');
    const normalizedId = String(rawId || '').trim().toUpperCase();

    if (!normalizedId) {
      equipmentIdInput.value = '';
      showEquipmentError(
        'Equipment ID Missing',
        'No Equipment ID was found in the URL. Please scan a valid LabSentry QR code on a computer to submit a complaint.',
        false
      );
      return;
    }

    if (!EQUIPMENT_ID_PATTERN.test(normalizedId)) {
      equipmentIdInput.value = normalizedId;
      showEquipmentError(
        'Invalid Equipment ID Format',
        `The Equipment ID "${normalizedId}" is not valid. Please scan an official LabSentry QR code (e.g. LAB-101-PC-04).`,
        false
      );
      return;
    }

    equipmentIdInput.value = normalizedId;
    equipmentAlert.hidden = true;
    equipmentRetryWrap.hidden = true;
    submitBtn.disabled = true;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), config.REQUEST_TIMEOUT_MS);

    try {
      const lookupUrl = `${config.EQUIPMENT_API_URL.replace(/\/+$/, '')}/${encodeURIComponent(normalizedId)}`;
      const res = await fetch(lookupUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });

      const payload = await res.json().catch(() => null);

      if (res.status === 404) {
        showEquipmentError(
          'Invalid or Inactive Equipment',
          (payload && payload.message) ||
            `Equipment "${normalizedId}" was not found or is currently inactive.`,
          false
        );
        return;
      }

      if (res.status === 429) {
        showEquipmentError(
          'Too Many Requests',
          'Too many requests from your network. Please wait a moment and try again.',
          true
        );
        return;
      }

      if (!res.ok || !payload || !payload.data) {
        showEquipmentError(
          'Server Unavailable',
          (payload && payload.message) ||
            'Cannot reach the LabSentry server right now. Please try again.',
          true
        );
        return;
      }

      const eq = payload.data;
      verifiedEquipmentId = eq.equipmentId || normalizedId;
      isEquipmentValid = true;
      equipmentIdInput.value = verifiedEquipmentId;
      equipmentAlert.hidden = true;
      detectedComputerName.textContent = eq.equipmentName || 'Laboratory Equipment';
      detectedLabName.textContent = eq.labNumber || 'Computer Laboratory';
      detectedEquipmentBadge.textContent = verifiedEquipmentId;
      equipmentBanner.hidden = false;
      submitBtn.disabled = false;
      setFieldError(equipmentIdInput, '');
    } catch {
      showEquipmentError(
        'Cannot Reach Server',
        'Unable to verify this equipment with the LabSentry backend. Check your connection and try again.',
        true
      );
    } finally {
      clearTimeout(timeoutId);
    }
  }

  function validateRollNumber() {
    const value = rollNumberInput.value.trim();
    if (!value) {
      return setFieldError(rollNumberInput, 'Please enter your roll number.');
    }
    if (!ROLL_NUMBER_PATTERN.test(value) || value.length > 50) {
      return setFieldError(
        rollNumberInput,
        'Roll number must be 2-30 characters using letters, numbers, "-" or "/".'
      );
    }
    return setFieldError(rollNumberInput, '');
  }

  function validateCategory() {
    const value = categorySelect.value;
    if (!value || !config.COMPLAINT_CATEGORIES.includes(value)) {
      return setFieldError(categorySelect, 'Please select a complaint category.');
    }
    return setFieldError(categorySelect, '');
  }

  function validateSeverity() {
    const value = severitySelect.value;
    if (!value || !config.COMPLAINT_SEVERITIES.includes(value)) {
      return setFieldError(severitySelect, 'Please select an issue severity level.');
    }
    return setFieldError(severitySelect, '');
  }

  function updateDescriptionCounter() {
    if (!descriptionCounter) return;
    const len = descriptionInput.value.length;
    descriptionCounter.textContent = `${len} / 1000 characters`;
  }

  function validateDescription() {
    const value = descriptionInput.value.trim();
    if (value.length < 5) {
      return setFieldError(
        descriptionInput,
        'Description must be at least 5 characters (excluding leading/trailing spaces).'
      );
    }
    if (value.length > 1000) {
      return setFieldError(descriptionInput, 'Description cannot exceed 1000 characters.');
    }
    return setFieldError(descriptionInput, '');
  }

  function setSubmittingState(loading) {
    isSubmitting = loading;
    submitBtn.disabled = loading || !isEquipmentValid;
    submitSpinner.hidden = !loading;
    submitBtnText.textContent = loading ? 'Submitting Complaint...' : 'Submit Complaint';
  }

  function showFormStatusError(title, message) {
    formStatusTitle.textContent = title;
    formStatusMessage.textContent = message;
    formStatusAlert.hidden = false;
    formStatusAlert.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    announceMessage(`${title}: ${message}`);
  }

  function hideFormStatusError() {
    formStatusAlert.hidden = true;
    formStatusMessage.textContent = '';
  }

  [equipmentIdInput, rollNumberInput, categorySelect, severitySelect, descriptionInput].forEach(
    (el) => {
      if (el && !el.hasAttribute('aria-invalid')) {
        el.setAttribute('aria-invalid', 'false');
      }
    }
  );

  if (equipmentRetryBtn) {
    equipmentRetryBtn.addEventListener('click', detectEquipmentFromUrl);
  }

  detectEquipmentFromUrl();
  updateDescriptionCounter();

  const fieldValidators = new Map([
    [rollNumberInput, validateRollNumber],
    [categorySelect, validateCategory],
    [severitySelect, validateSeverity],
    [descriptionInput, validateDescription],
  ]);

  const touchedFields = new WeakSet();

  form.addEventListener(
    'blur',
    (event) => {
      const target = event.target;
      const validateFn = fieldValidators.get(target);
      if (!validateFn) return;
      touchedFields.add(target);
      const valid = validateFn();
      if (!valid) {
        const errEl = document.getElementById(target.dataset.error);
        if (errEl) announceMessage(errEl.textContent.trim());
      }
    },
    true
  );

  form.addEventListener('input', (event) => {
    const target = event.target;
    if (target === descriptionInput) {
      updateDescriptionCounter();
    }
    if (target === categorySelect || target === severitySelect) return;
    const validateFn = fieldValidators.get(target);
    if (!validateFn) return;
    if (touchedFields.has(target) || target.classList.contains('is-invalid')) {
      validateFn();
    }
  });

  categorySelect.addEventListener('change', () => {
    touchedFields.add(categorySelect);
    validateCategory();
  });

  severitySelect.addEventListener('change', () => {
    touchedFields.add(severitySelect);
    validateSeverity();
  });

  function mapServerErrorsToFields(errors) {
    if (!Array.isArray(errors)) return;
    errors.forEach((msg) => {
      const lower = String(msg || '').toLowerCase();
      if (lower.includes('category')) setFieldError(categorySelect, msg);
      else if (lower.includes('severity')) setFieldError(severitySelect, msg);
      else if (lower.includes('description')) setFieldError(descriptionInput, msg);
      else if (lower.includes('submittedby')) setFieldError(rollNumberInput, msg);
    });
  }

  async function submitComplaintToBackend(payloadBody) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), config.REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(config.COMPLAINT_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payloadBody),
        signal: controller.signal,
      });

      const payload = await response.json().catch(() => null);

      if (!response.ok || (payload && payload.success === false)) {
        if (response.status === 400 && payload && Array.isArray(payload.errors)) {
          mapServerErrorsToFields(payload.errors);
          throw new Error(
            `${payload.message || 'Validation failed'}: ${payload.errors.join('; ')}`
          );
        }
        if (response.status === 404) {
          throw new Error(
            (payload && payload.message) || 'This equipment is not registered or is inactive.'
          );
        }
        if (response.status === 429) {
          throw new Error(
            'Too many complaints submitted recently. Please wait a few minutes and try again.'
          );
        }
        if (response.status === 503) {
          throw new Error('The LabSentry database is temporarily unavailable. Please try again.');
        }
        const serverMsg =
          (payload && (payload.message || payload.error)) ||
          `Backend rejected the request (HTTP ${response.status}).`;
        throw new Error(serverMsg);
      }

      return payload || {};
    } catch (error) {
      if (error.name === 'AbortError') {
        throw new Error(
          'Request timed out while waiting for the backend server. Please try again.'
        );
      }
      if (error instanceof TypeError) {
        throw new Error(
          `Cannot connect to the LabSentry backend at ${config.COMPLAINT_API_URL}.`
        );
      }
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  function buildComplaintPayload() {
    return {
      equipmentId: verifiedEquipmentId,
      category: categorySelect.value,
      description: descriptionInput.value.trim(),
      severity: severitySelect.value,
      safetyConcern: Boolean(safetyCheckbox.checked),
      multipleUsersAffected: Boolean(multiUsersCheckbox.checked),
      equipmentUnavailable: Boolean(unavailableCheckbox.checked),
      submittedBy: rollNumberInput.value.trim(),
    };
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (isSubmitting) return;

    hideFormStatusError();

    if (!isEquipmentValid || !verifiedEquipmentId) {
      equipmentAlert.scrollIntoView({ behavior: 'smooth', block: 'center' });
      announceMessage(equipmentAlertMessage.textContent);
      return;
    }
    equipmentIdInput.value = verifiedEquipmentId;

    const checks = [
      { el: rollNumberInput, ok: validateRollNumber() },
      { el: categorySelect, ok: validateCategory() },
      { el: severitySelect, ok: validateSeverity() },
      { el: descriptionInput, ok: validateDescription() },
    ];

    const firstInvalid = checks.find((item) => !item.ok);
    if (firstInvalid) {
      firstInvalid.el.focus();
      const errEl = document.getElementById(firstInvalid.el.dataset.error);
      if (errEl) announceMessage(errEl.textContent.trim());
      return;
    }

    const payloadBody = buildComplaintPayload();
    setSubmittingState(true);

    try {
      const responseData = await submitComplaintToBackend(payloadBody);
      const complaintId =
        (responseData.data &&
          (responseData.data.complaintId || responseData.data.id || responseData.data._id)) ||
        responseData.complaintId ||
        responseData.id ||
        responseData._id ||
        '';

      const submissionRecord = {
        complaintId: complaintId ? String(complaintId) : '',
        equipmentId: verifiedEquipmentId,
        category: categorySelect.value,
        submittedAt: new Date().toISOString(),
        message: responseData.message || 'Complaint submitted successfully.',
      };

      try {
        sessionStorage.setItem('labsentry_last_submission', JSON.stringify(submissionRecord));
      } catch {
        // Ignore storage errors in restricted browsing modes
      }

      const successUrl = new URL('./success.html', window.location.href);
      successUrl.searchParams.set('equipmentId', verifiedEquipmentId);
      if (submissionRecord.complaintId) {
        successUrl.searchParams.set('complaintId', submissionRecord.complaintId);
      }

      window.location.assign(successUrl.toString());
    } catch (error) {
      showFormStatusError('Unable to Submit Complaint', error.message);
      setSubmittingState(false);
    }
  });
})();
