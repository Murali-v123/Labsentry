/**
 * LabSentry Repeated Equipment Failure Detection Engine
 *
 * Groups complaints by Equipment ID, filters out duplicate/withdrawn tickets,
 * analyzes complaint frequency within the rolling 30-day window, and classifies
 * each asset as:
 *   - 0 or 1 genuine complaint in 30 days -> Normal
 *   - 2 genuine complaints in 30 days      -> Monitor
 *   - 3+ genuine complaints in 30 days     -> Repeated Failure
 */
(function (global) {
  'use strict';

  var DEFAULT_WINDOW_DAYS = 30;

  function isGenuineFailureComplaint(complaint) {
    if (!complaint) return false;
    var status = String(complaint.status || '').trim().toLowerCase();
    if (complaint.isDuplicate === true || status === 'duplicate') return false;
    if (complaint.isWithdrawn === true || status === 'withdrawn') return false;
    return true;
  }

  function getMostCommonCategory(complaints) {
    if (!complaints.length) return { mostCommon: 'None', categoryCounts: {} };
    var counts = {};
    complaints.forEach(function (c) {
      var cat = c.category || 'Other';
      counts[cat] = (counts[cat] || 0) + 1;
    });

    var topCat = 'Other';
    var topCount = -1;
    Object.keys(counts).forEach(function (cat) {
      if (counts[cat] > topCount) {
        topCount = counts[cat];
        topCat = cat;
      }
    });

    return { mostCommon: topCat, categoryCounts: counts };
  }

  function classifyFailureCount(count30d) {
    if (count30d >= 3) {
      return {
        label: 'Repeated Failure',
        badgeClass: 'status-repeated',
        severityOrder: 3
      };
    }
    if (count30d === 2) {
      return {
        label: 'Monitor',
        badgeClass: 'status-monitor',
        severityOrder: 2
      };
    }
    return {
      label: 'Normal',
      badgeClass: 'status-normal',
      severityOrder: 1
    };
  }

  function analyzeEquipmentFailures(complaints, equipmentList, windowDays) {
    var days = Number(windowDays) > 0 ? Number(windowDays) : DEFAULT_WINDOW_DAYS;
    var nowMs = Date.now();
    var cutoffMs = nowMs - days * 24 * 60 * 60 * 1000;

    var byEquipment = {};

    // Pre-seed with known equipment so healthy assets with 0 complaints appear cleanly
    if (Array.isArray(equipmentList)) {
      equipmentList.forEach(function (eq) {
        if (eq && eq.equipmentId) {
          byEquipment[eq.equipmentId] = {
            equipmentId: eq.equipmentId,
            equipmentName: eq.equipmentName || eq.equipmentId,
            labNumber: eq.labNumber || 'Unknown',
            genuine: [],
            excluded: []
          };
        }
      });
    }

    if (Array.isArray(complaints)) {
      complaints.forEach(function (c) {
        if (!c || !c.equipmentId) return;
        if (!byEquipment[c.equipmentId]) {
          byEquipment[c.equipmentId] = {
            equipmentId: c.equipmentId,
            equipmentName: c.equipmentId,
            labNumber: c.labNumber || 'Unknown',
            genuine: [],
            excluded: []
          };
        }
        if (isGenuineFailureComplaint(c)) {
          byEquipment[c.equipmentId].genuine.push(c);
        } else {
          byEquipment[c.equipmentId].excluded.push(c);
        }
      });
    }

    var results = Object.keys(byEquipment).map(function (eqId) {
      var bucket = byEquipment[eqId];
      var sortedHistory = bucket.genuine.slice().sort(function (a, b) {
        return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      });

      var recent30d = sortedHistory.filter(function (c) {
        var t = new Date(c.createdAt || 0).getTime();
        return !isNaN(t) && t >= cutoffMs;
      });

      var catStats = getMostCommonCategory(sortedHistory);
      var recurringCategories = Object.keys(catStats.categoryCounts)
        .filter(function (cat) {
          return catStats.categoryCounts[cat] >= 2;
        })
        .map(function (cat) {
          return cat + ' (' + catStats.categoryCounts[cat] + ')';
        });

      var cls = classifyFailureCount(recent30d.length);
      var lastComplaintDate = sortedHistory.length ? sortedHistory[0].createdAt : null;

      return {
        equipmentId: eqId,
        equipmentName: bucket.equipmentName,
        labNumber: bucket.labNumber,
        totalComplaints: sortedHistory.length,
        excludedComplaints: bucket.excluded.length,
        complaintsLast30Days: recent30d.length,
        mostCommonCategory: catStats.mostCommon,
        categoryCounts: catStats.categoryCounts,
        recurringCategories: recurringCategories,
        lastComplaintDate: lastComplaintDate,
        classification: cls.label,
        badgeClass: cls.badgeClass,
        severityOrder: cls.severityOrder,
        isRepeatedFailure: recent30d.length >= 3,
        history: sortedHistory
      };
    });

    results.sort(function (a, b) {
      if (b.severityOrder !== a.severityOrder) {
        return b.severityOrder - a.severityOrder;
      }
      if (b.complaintsLast30Days !== a.complaintsLast30Days) {
        return b.complaintsLast30Days - a.complaintsLast30Days;
      }
      return b.totalComplaints - a.totalComplaints;
    });

    return results;
  }

  function analyzeSingleEquipment(equipmentId, complaints, windowDays) {
    var list = analyzeEquipmentFailures(complaints, [{ equipmentId: equipmentId }], windowDays);
    return list[0] || null;
  }

  global.LabSentryFailureDetection = {
    DEFAULT_WINDOW_DAYS: DEFAULT_WINDOW_DAYS,
    isGenuineFailureComplaint: isGenuineFailureComplaint,
    classifyFailureCount: classifyFailureCount,
    analyzeEquipmentFailures: analyzeEquipmentFailures,
    analyzeSingleEquipment: analyzeSingleEquipment
  };
})(window);
