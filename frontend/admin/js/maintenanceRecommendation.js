/**
 * LabSentry Explainable Repair vs. Replacement Recommendation Engine
 *
 * Advisory rule-based system (supports lab assistant decisions; does NOT
 * automatically mark equipment unusable or replace technical inspection).
 *
 * Outputs one of 4 recommendations:
 *   1. Continue Monitoring
 *   2. Schedule Inspection
 *   3. Recommend Repair
 *   4. Review for Replacement
 */
(function (global) {
  'use strict';

  var RECOMMENDATIONS = {
    MONITOR: 'Continue Monitoring',
    INSPECT: 'Schedule Inspection',
    REPAIR: 'Recommend Repair',
    REPLACE_REVIEW: 'Review for Replacement'
  };

  function computeAgeYears(purchaseDate) {
    if (!purchaseDate) return null;
    var parsed = new Date(purchaseDate);
    if (isNaN(parsed.getTime())) return null;
    var diffMs = Date.now() - parsed.getTime();
    var years = diffMs / (1000 * 60 * 60 * 24 * 365.25);
    return Math.max(0, Number(years.toFixed(1)));
  }

  function evaluateEquipment(equipment, failureSummary) {
    var eq = equipment || {};
    var failure = failureSummary || {
      complaintsLast30Days: 0,
      totalComplaints: 0,
      classification: 'Normal',
      mostCommonCategory: 'None'
    };

    var ageYears = computeAgeYears(eq.purchaseDate);
    var complaints30d = Number(failure.complaintsLast30Days || 0);
    var totalComplaints = Number(failure.totalComplaints || 0);
    var previousRepairs =
      typeof eq.previousRepairs === 'number' ? eq.previousRepairs : null;
    var condition = String(eq.condition || 'Unknown').trim();
    var conditionLower = condition.toLowerCase();

    var repairCost =
      typeof eq.estimatedRepairCost === 'number' && !isNaN(eq.estimatedRepairCost)
        ? eq.estimatedRepairCost
        : null;
    var replacementCost =
      typeof eq.estimatedReplacementCost === 'number' && !isNaN(eq.estimatedReplacementCost)
        ? eq.estimatedReplacementCost
        : null;

    var costRatio =
      repairCost !== null && replacementCost !== null && replacementCost > 0
        ? repairCost / replacementCost
        : null;

    var factors = [];
    var missingFields = [];

    if (ageYears === null) missingFields.push('purchase date');
    if (previousRepairs === null) missingFields.push('previous repair count');
    if (!eq.condition) missingFields.push('equipment condition');
    if (repairCost === null || replacementCost === null) {
      missingFields.push('repair/replacement cost estimates');
    }

    var isOlderAsset = ageYears !== null && ageYears >= 4.5;
    var hasRepeatedFailures = complaints30d >= 3 || failure.classification === 'Repeated Failure';
    var hasMonitorComplaints = complaints30d === 2;
    var hasManyRepairs = previousRepairs !== null && previousRepairs >= 3;
    var isPoorOrCritical = conditionLower === 'poor' || conditionLower === 'critical';
    var isHighRepairCostRatio = costRatio !== null && costRatio >= 0.5;

    // Collect explainable evidence factors
    if (hasRepeatedFailures) {
      factors.push(
        complaints30d + ' genuine complaints recorded within the last 30 days (Repeated Failure).'
      );
    } else if (hasMonitorComplaints) {
      factors.push(complaints30d + ' complaints recorded in the last 30 days (Monitor threshold).');
    } else if (totalComplaints > 0) {
      factors.push(totalComplaints + ' total historical complaint(s) on record.');
    } else {
      factors.push('No recent failure complaints recorded.');
    }

    if (previousRepairs !== null) {
      if (hasManyRepairs) {
        factors.push(previousRepairs + ' previous repairs completed, indicating recurring wear.');
      } else if (previousRepairs > 0) {
        factors.push(previousRepairs + ' previous repair(s) logged.');
      }
    }

    if (ageYears !== null) {
      factors.push(
        'Estimated equipment age is ' +
          ageYears +
          ' year(s)' +
          (isOlderAsset ? ' (approaching/past typical 4.5-year lab lifecycle).' : '.')
      );
    }

    if (condition !== 'Unknown') {
      factors.push('Current reported physical condition: ' + condition + '.');
    }

    if (costRatio !== null) {
      var pct = Math.round(costRatio * 100);
      factors.push(
        'Estimated repair cost is ' +
          pct +
          '% of replacement cost (' +
          (global.LabSentryConfig ? global.LabSentryConfig.CURRENCY_SYMBOL : '$') +
          repairCost +
          ' vs. ' +
          (global.LabSentryConfig ? global.LabSentryConfig.CURRENCY_SYMBOL : '$') +
          replacementCost +
          ').'
      );
    }

    // Rule-based advisory decision tree
    var recommendation = RECOMMENDATIONS.MONITOR;
    var badgeClass = 'rec-monitor';
    var summaryReason = '';

    var replaceSignals = 0;
    if (isOlderAsset && (hasRepeatedFailures || hasManyRepairs)) replaceSignals += 2;
    if (isHighRepairCostRatio) replaceSignals += 2;
    if (conditionLower === 'critical') replaceSignals += 2;
    else if (conditionLower === 'poor' && hasManyRepairs) replaceSignals += 1;
    if (hasRepeatedFailures && hasManyRepairs) replaceSignals += 1;

    if (replaceSignals >= 3 || (isOlderAsset && hasRepeatedFailures && isPoorOrCritical)) {
      recommendation = RECOMMENDATIONS.REPLACE_REVIEW;
      badgeClass = 'rec-replace';
      summaryReason =
        'Recommended for replacement review due to combined lifecycle age, repeated failures/repairs, or unfavorable repair-to-replacement cost ratio.';
    } else if (
      hasRepeatedFailures ||
      isPoorOrCritical ||
      (complaints30d >= 1 && String(eq.maintenanceStatus || '').toLowerCase() === 'needs repair')
    ) {
      if (hasManyRepairs || (costRatio !== null && costRatio < 0.5 && complaints30d >= 1)) {
        recommendation = RECOMMENDATIONS.REPAIR;
        badgeClass = 'rec-repair';
        summaryReason =
          'Targeted repair is recommended based on active faults/condition while repair cost remains below replacement review thresholds.';
      } else {
        recommendation = RECOMMENDATIONS.INSPECT;
        badgeClass = 'rec-inspect';
        summaryReason =
          'Technical inspection is recommended to diagnose root causes of repeated or recent equipment issues.';
      }
    } else if (hasMonitorComplaints || hasManyRepairs || conditionLower === 'fair') {
      recommendation = RECOMMENDATIONS.INSPECT;
      badgeClass = 'rec-inspect';
      summaryReason =
        'Schedule a preventive technical inspection to address moderate warning signs before downtime occurs.';
    } else {
      recommendation = RECOMMENDATIONS.MONITOR;
      badgeClass = 'rec-monitor';
      summaryReason =
        'Asset indicators are stable; continue routine monitoring during standard lab checks.';
    }

    var missingNote =
      missingFields.length > 0
        ? ' Note: Missing ' + missingFields.join(', ') + '; recommendation uses available fields only.'
        : '';

    var explanation =
      summaryReason +
      missingNote +
      ' Advisory only: final action requires lab assistant technical inspection.';

    return {
      equipmentId: eq.equipmentId || failure.equipmentId,
      recommendation: recommendation,
      badgeClass: badgeClass,
      ageYears: ageYears,
      costRatioPercent: costRatio !== null ? Math.round(costRatio * 100) : null,
      repairCost: repairCost,
      replacementCost: replacementCost,
      factors: factors,
      missingFields: missingFields,
      explanation: explanation,
      advisoryNotice:
        'Decision-support recommendation only; does not automatically decommission equipment.'
    };
  }

  global.LabSentryMaintenanceRecommendation = {
    RECOMMENDATIONS: RECOMMENDATIONS,
    computeAgeYears: computeAgeYears,
    evaluateEquipment: evaluateEquipment
  };
})(window);
