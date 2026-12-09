/**
 * LabSentry Rule-Based Complaint Priority Engine
 *
 * Explainable, deterministic scoring system (NOT machine learning).
 *
 * Scoring Weights:
 *   - Severity: Critical = 40, Moderate = 25, Minor = 10
 *   - Safety Concern: +30 (also independently triggers an Immediate Review Alert)
 *   - Multiple Users Affected: +15
 *   - Equipment Unavailable: +15
 *
 * Score Bands:
 *   - 70–100 : High
 *   - 40–69  : Medium
 *   - 0–39   : Low
 */
(function (global) {
  'use strict';

  var SEVERITY_POINTS = {
    critical: 40,
    moderate: 25,
    minor: 10
  };

  var WEIGHTS = {
    SAFETY_CONCERN: 30,
    MULTIPLE_USERS: 15,
    EQUIPMENT_UNAVAILABLE: 15
  };

  function normalizeSeverity(severity) {
    var val = String(severity || 'Minor').trim().toLowerCase();
    if (val === 'critical') return 'Critical';
    if (val === 'moderate') return 'Moderate';
    return 'Minor';
  }

  function badgeClassForLevel(level) {
    if (level === 'High') return 'priority-high';
    if (level === 'Medium') return 'priority-medium';
    return 'priority-low';
  }

  function calculatePriority(complaint) {
    var input = complaint || {};
    var severityLabel = normalizeSeverity(input.severity);
    var severityScore = SEVERITY_POINTS[severityLabel.toLowerCase()] || SEVERITY_POINTS.minor;

    var hasSafetyConcern = Boolean(input.safetyConcern);
    var multipleUsers = Boolean(input.multipleUsersAffected);
    var unavailable = Boolean(input.equipmentUnavailable);

    var breakdown = [
      {
        factor: 'Severity (' + severityLabel + ')',
        points: severityScore,
        active: true
      }
    ];

    var totalScore = severityScore;

    if (hasSafetyConcern) {
      totalScore += WEIGHTS.SAFETY_CONCERN;
      breakdown.push({
        factor: 'Safety Concern',
        points: WEIGHTS.SAFETY_CONCERN,
        active: true
      });
    }

    if (multipleUsers) {
      totalScore += WEIGHTS.MULTIPLE_USERS;
      breakdown.push({
        factor: 'Multiple Users Affected',
        points: WEIGHTS.MULTIPLE_USERS,
        active: true
      });
    }

    if (unavailable) {
      totalScore += WEIGHTS.EQUIPMENT_UNAVAILABLE;
      breakdown.push({
        factor: 'Equipment Unavailable',
        points: WEIGHTS.EQUIPMENT_UNAVAILABLE,
        active: true
      });
    }

    if (totalScore > 100) {
      totalScore = 100;
    }

    var level = 'Low';
    if (totalScore >= 70) {
      level = 'High';
    } else if (totalScore >= 40) {
      level = 'Medium';
    }
    var badgeClass = badgeClassForLevel(level);

    var reasons = breakdown.map(function (item) {
      return item.factor + ' (+' + item.points + ')';
    });

    var explanation =
      'Scored ' +
      totalScore +
      '/100 (' +
      level +
      ') based on: ' +
      reasons.join(', ') +
      '.';

    if (hasSafetyConcern) {
      explanation +=
        ' Immediate safety review alert triggered because a safety risk was reported.';
    }

    return {
      score: totalScore,
      level: level,
      badgeClass: badgeClass,
      safetyAlert: hasSafetyConcern,
      breakdown: breakdown,
      explanation: explanation,
      engineType: 'Rule-Based Priority Engine'
    };
  }

  /**
   * Resolves the authoritative priority object for display & sorting.
   * When backend priority (string) is present, it is preserved; manual overrides
   * are never overwritten by the local rule-based calculation.
   */
  function resolveComplaintPriority(c) {
    var computed = calculatePriority(c);
    if (c && typeof c.priority === 'string' && c.priority) {
      var authLevel = c.priority;
      var authScore =
        typeof c.priorityScore === 'number' ? c.priorityScore : computed.score;
      return {
        score: authScore,
        level: authLevel,
        badgeClass: badgeClassForLevel(authLevel),
        safetyAlert: Boolean(c.safetyConcern),
        overridden: Boolean(c.priorityOverridden),
        breakdown: computed.breakdown,
        explanation: c.priorityOverridden
          ? 'Manually overridden by admin to ' + authLevel + ' (' + authScore + '/100). Rule-based recommendation: ' + computed.level + ' (' + computed.score + '/100).'
          : computed.explanation,
        recommended: computed,
        engineType: computed.engineType
      };
    }
    if (c && c.priority && typeof c.priority === 'object' && c.priority.level) {
      return c.priority;
    }
    return computed;
  }

  function sortByPriorityDesc(a, b) {
    var pa = resolveComplaintPriority(a);
    var pb = resolveComplaintPriority(b);

    if (pb.score !== pa.score) {
      return pb.score - pa.score;
    }
    if (pb.safetyAlert !== pa.safetyAlert) {
      return pb.safetyAlert ? 1 : -1;
    }
    var dateA = new Date(a.createdAt || 0).getTime();
    var dateB = new Date(b.createdAt || 0).getTime();
    return dateB - dateA;
  }

  function enrichAndSortComplaints(complaints) {
    if (!Array.isArray(complaints)) return [];
    return complaints
      .map(function (c) {
        var copy = Object.assign({}, c);
        copy.priority = resolveComplaintPriority(copy);
        return copy;
      })
      .sort(sortByPriorityDesc);
  }

  function getPriorityDistribution(complaints) {
    var counts = { High: 0, Medium: 0, Low: 0, safetyAlerts: 0 };
    if (!Array.isArray(complaints)) return counts;

    complaints.forEach(function (c) {
      var p = resolveComplaintPriority(c);
      if (counts[p.level] !== undefined) {
        counts[p.level] += 1;
      }
      if (p.safetyAlert && c.status !== 'Resolved' && !c.isDuplicate && !c.isWithdrawn) {
        counts.safetyAlerts += 1;
      }
    });
    return counts;
  }

  global.LabSentryPriorityEngine = {
    SEVERITY_POINTS: SEVERITY_POINTS,
    WEIGHTS: WEIGHTS,
    calculatePriority: calculatePriority,
    resolveComplaintPriority: resolveComplaintPriority,
    sortByPriorityDesc: sortByPriorityDesc,
    enrichAndSortComplaints: enrichAndSortComplaints,
    getPriorityDistribution: getPriorityDistribution
  };
})(window);
