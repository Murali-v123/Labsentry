/**
 * LabSentry Rule-Based Complaint Priority Engine (Backend Port)
 *
 * Faithful port of frontend/admin/js/priorityEngine.js:
 *   - Severity: Critical = 40, Moderate = 25, Minor = 10
 *   - Safety Concern: +30
 *   - Multiple Users Affected: +15
 *   - Equipment Unavailable: +15
 *   - Score capped at 100
 *   - Bands: >= 70 High, >= 40 Medium, else Low
 */

const SEVERITY_POINTS = {
  critical: 40,
  moderate: 25,
  minor: 10,
};

const WEIGHTS = {
  SAFETY_CONCERN: 30,
  MULTIPLE_USERS: 15,
  EQUIPMENT_UNAVAILABLE: 15,
};

function normalizeSeverity(severity) {
  const val = String(severity || 'Minor').trim().toLowerCase();
  if (val === 'critical') return 'Critical';
  if (val === 'moderate') return 'Moderate';
  return 'Minor';
}

/**
 * Calculates priority score (0-100) and level ('High' | 'Medium' | 'Low').
 *
 * @param {{
 *   severity?: string,
 *   safetyConcern?: boolean,
 *   multipleUsersAffected?: boolean,
 *   equipmentUnavailable?: boolean
 * }} complaint
 * @returns {{ score: number, level: 'High' | 'Medium' | 'Low', safetyAlert: boolean }}
 */
function calculatePriority(complaint) {
  const input = complaint || {};
  const severityLabel = normalizeSeverity(input.severity);
  const severityScore =
    SEVERITY_POINTS[severityLabel.toLowerCase()] || SEVERITY_POINTS.minor;

  const hasSafetyConcern = Boolean(input.safetyConcern);
  const multipleUsers = Boolean(input.multipleUsersAffected);
  const unavailable = Boolean(input.equipmentUnavailable);

  let totalScore = severityScore;
  if (hasSafetyConcern) totalScore += WEIGHTS.SAFETY_CONCERN;
  if (multipleUsers) totalScore += WEIGHTS.MULTIPLE_USERS;
  if (unavailable) totalScore += WEIGHTS.EQUIPMENT_UNAVAILABLE;

  if (totalScore > 100) {
    totalScore = 100;
  }

  let level = 'Low';
  if (totalScore >= 70) {
    level = 'High';
  } else if (totalScore >= 40) {
    level = 'Medium';
  }

  return {
    score: totalScore,
    level,
    safetyAlert: hasSafetyConcern,
  };
}

module.exports = {
  SEVERITY_POINTS,
  WEIGHTS,
  normalizeSeverity,
  calculatePriority,
};
