/**
 * LabSentry Dynamic QR Code Manager (Admin Dashboard)
 *
 * Generates QR codes dynamically from MongoDB equipment records,
 * supports PNG, JPG, individual PDF, and bulk active-only printable PDF exports.
 */
(function (global) {
  'use strict';

  function normalizeBaseUrl(url) {
    var fallback = (global.LabSentryConfig && global.LabSentryConfig.STUDENT_BASE_URL) || 'http://localhost:5500';
    return String(url || fallback).trim().replace(/\/+$/, '');
  }

  function buildQrUrl(equipmentId, studentBaseUrl) {
    var base = normalizeBaseUrl(studentBaseUrl);
    return base + '/complaint.html?equipmentId=' + encodeURIComponent(String(equipmentId || '').trim().toUpperCase());
  }

  function renderQrDataUrl(targetUrl, fallbackDataUrl) {
    if (global.QRCode && typeof global.QRCode.toDataURL === 'function') {
      return global.QRCode.toDataURL(targetUrl, {
        type: 'image/png',
        width: 420,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: {
          dark: '#1E293B',
          light: '#FFFFFF'
        }
      });
    }
    if (fallbackDataUrl) {
      return Promise.resolve(fallbackDataUrl);
    }
    return Promise.reject(new Error('QR code library failed to load.'));
  }

  function triggerDownload(dataUrl, filename) {
    var a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function downloadPng(equipment, studentBaseUrl) {
    var url = buildQrUrl(equipment.equipmentId, studentBaseUrl);
    return renderQrDataUrl(url, equipment.qrDataUrl).then(function (dataUrl) {
      triggerDownload(dataUrl, equipment.equipmentId + '-QR.png');
    });
  }

  function downloadJpg(equipment, studentBaseUrl) {
    var url = buildQrUrl(equipment.equipmentId, studentBaseUrl);
    return renderQrDataUrl(url, equipment.qrDataUrl).then(function (pngDataUrl) {
      return new Promise(function (resolve, reject) {
        var img = new Image();
        img.onload = function () {
          var canvas = document.createElement('canvas');
          canvas.width = 480;
          canvas.height = 560;
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          ctx.drawImage(img, 30, 20, 420, 420);

          ctx.fillStyle = '#0F172A';
          ctx.font = 'bold 22px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(equipment.equipmentId, canvas.width / 2, 472);

          ctx.fillStyle = '#334155';
          ctx.font = '16px sans-serif';
          ctx.fillText(String(equipment.equipmentName || '').slice(0, 38), canvas.width / 2, 502);
          ctx.fillText(String(equipment.labNumber || '').slice(0, 38), canvas.width / 2, 528);

          var jpgDataUrl = canvas.toDataURL('image/jpeg', 0.95);
          triggerDownload(jpgDataUrl, equipment.equipmentId + '-QR.jpg');
          resolve();
        };
        img.onerror = function () {
          reject(new Error('Failed to render QR image for JPG export.'));
        };
        img.src = pngDataUrl;
      });
    });
  }

  function getJsPdfCtor() {
    if (global.jspdf && global.jspdf.jsPDF) return global.jspdf.jsPDF;
    if (global.jsPDF) return global.jsPDF;
    return null;
  }

  function downloadIndividualPdf(equipment, studentBaseUrl) {
    var JsPDF = getJsPdfCtor();
    if (!JsPDF) {
      return Promise.reject(new Error('PDF library (jsPDF) is not loaded.'));
    }

    var url = buildQrUrl(equipment.equipmentId, studentBaseUrl);
    return renderQrDataUrl(url, equipment.qrDataUrl).then(function (pngDataUrl) {
      var doc = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      doc.setFontSize(18);
      doc.text('LabSentry Equipment QR Label', 105, 25, { align: 'center' });

      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(40, 38, 130, 155, 4, 4);

      doc.addImage(pngDataUrl, 'PNG', 55, 48, 100, 100);

      doc.setFontSize(16);
      doc.text(String(equipment.equipmentId), 105, 160, { align: 'center' });
      doc.setFontSize(12);
      doc.text(String(equipment.equipmentName || ''), 105, 170, { align: 'center' });
      doc.setFontSize(11);
      doc.setTextColor(71, 85, 105);
      doc.text('Lab: ' + String(equipment.labNumber || ''), 105, 178, { align: 'center' });
      doc.text('Type: ' + String(equipment.equipmentType || 'N/A'), 105, 185, { align: 'center' });

      doc.setFontSize(8);
      doc.text(url, 105, 205, { align: 'center' });

      doc.save(equipment.equipmentId + '-QR.pdf');
    });
  }

  function downloadBulkPdf(equipmentList, studentBaseUrl) {
    var JsPDF = getJsPdfCtor();
    if (!JsPDF) {
      return Promise.reject(new Error('PDF library (jsPDF) is not loaded.'));
    }

    var activeItems = (equipmentList || []).filter(function (eq) {
      return eq && eq.isActive !== false;
    });

    if (!activeItems.length) {
      return Promise.reject(new Error('No active equipment available for bulk QR export.'));
    }

    var tasks = activeItems.map(function (eq) {
      var url = buildQrUrl(eq.equipmentId, studentBaseUrl);
      return renderQrDataUrl(url, eq.qrDataUrl).then(function (dataUrl) {
        return { eq: eq, url: url, dataUrl: dataUrl };
      });
    });

    return Promise.all(tasks).then(function (items) {
      var doc = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      var cols = 2;
      var rows = 3;
      var perPage = cols * rows;
      var cardW = 85;
      var cardH = 82;
      var marginX = 14;
      var marginY = 18;
      var gapX = 12;
      var gapY = 8;

      items.forEach(function (entry, idx) {
        if (idx > 0 && idx % perPage === 0) {
          doc.addPage();
        }
        var posInPage = idx % perPage;
        var col = posInPage % cols;
        var row = Math.floor(posInPage / cols);
        var x = marginX + col * (cardW + gapX);
        var y = marginY + row * (cardH + gapY);

        if (posInPage === 0) {
          doc.setFontSize(10);
          doc.setTextColor(100, 116, 139);
          doc.text('LabSentry Active Equipment QR Labels', marginX, 11);
        }

        doc.setDrawColor(203, 213, 225);
        doc.roundedRect(x, y, cardW, cardH, 3, 3);

        doc.addImage(entry.dataUrl, 'PNG', x + 17.5, y + 5, 50, 50);

        doc.setTextColor(15, 23, 42);
        doc.setFontSize(11);
        doc.text(String(entry.eq.equipmentId), x + cardW / 2, y + 61, { align: 'center' });

        doc.setFontSize(9);
        doc.setTextColor(51, 65, 85);
        doc.text(String(entry.eq.equipmentName || '').slice(0, 32), x + cardW / 2, y + 67, {
          align: 'center'
        });
        doc.text(String(entry.eq.labNumber || '').slice(0, 32), x + cardW / 2, y + 73, {
          align: 'center'
        });
      });

      doc.save('LabSentry-Active-Equipment-QR-Codes.pdf');
      return items.length;
    });
  }

  global.LabSentryQR = {
    normalizeBaseUrl: normalizeBaseUrl,
    buildQrUrl: buildQrUrl,
    renderQrDataUrl: renderQrDataUrl,
    downloadPng: downloadPng,
    downloadJpg: downloadJpg,
    downloadIndividualPdf: downloadIndividualPdf,
    downloadBulkPdf: downloadBulkPdf
  };
})(window);
