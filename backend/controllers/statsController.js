const Complaint = require('../models/Complaint');
const Equipment = require('../models/Equipment');

/**
 * GET /api/dashboard/stats and GET /api/complaints/stats (Admin)
 * Returns all-time aggregated complaint and equipment statistics.
 */
async function getStats(req, res, next) {
  try {
    const [aggResult, totalEquipment] = await Promise.all([
      Complaint.aggregate([
        {
          $facet: {
            totals: [
              {
                $group: {
                  _id: null,
                  totalComplaints: { $sum: 1 },
                  pendingComplaints: {
                    $sum: { $cond: [{ $eq: ['$status', 'Pending'] }, 1, 0] },
                  },
                  inProgressComplaints: {
                    $sum: { $cond: [{ $eq: ['$status', 'In Progress'] }, 1, 0] },
                  },
                  resolvedComplaints: {
                    $sum: { $cond: [{ $eq: ['$status', 'Resolved'] }, 1, 0] },
                  },
                  duplicateComplaints: {
                    $sum: { $cond: [{ $eq: ['$status', 'Duplicate'] }, 1, 0] },
                  },
                  withdrawnComplaints: {
                    $sum: { $cond: [{ $eq: ['$status', 'Withdrawn'] }, 1, 0] },
                  },
                  highPriorityComplaints: {
                    $sum: {
                      $cond: [
                        {
                          $and: [
                            { $eq: ['$priority', 'High'] },
                            { $not: { $in: ['$status', ['Duplicate', 'Withdrawn']] } },
                          ],
                        },
                        1,
                        0,
                      ],
                    },
                  },
                  openHighPriorityComplaints: {
                    $sum: {
                      $cond: [
                        {
                          $and: [
                            { $eq: ['$priority', 'High'] },
                            { $in: ['$status', ['Pending', 'In Progress']] },
                          ],
                        },
                        1,
                        0,
                      ],
                    },
                  },
                  activeSafetyAlerts: {
                    $sum: {
                      $cond: [
                        {
                          $and: [
                            { $eq: ['$safetyConcern', true] },
                            { $in: ['$status', ['Pending', 'In Progress']] },
                          ],
                        },
                        1,
                        0,
                      ],
                    },
                  },
                },
              },
            ],
            topEquipment: [
              {
                $match: {
                  status: { $nin: ['Duplicate', 'Withdrawn'] },
                },
              },
              { $group: { _id: '$equipmentId', count: { $sum: 1 } } },
              { $sort: { count: -1, _id: 1 } },
              { $limit: 5 },
              { $project: { _id: 0, equipmentId: '$_id', count: 1 } },
            ],
          },
        },
      ]),
      Equipment.countDocuments({ isActive: true }),
    ]);

    const facet = aggResult[0] || {};
    const summary = (facet.totals && facet.totals[0]) || {};

    return res.status(200).json({
      success: true,
      message: 'Statistics retrieved',
      data: {
        totalComplaints: summary.totalComplaints || 0,
        pendingComplaints: summary.pendingComplaints || 0,
        inProgressComplaints: summary.inProgressComplaints || 0,
        resolvedComplaints: summary.resolvedComplaints || 0,
        duplicateComplaints: summary.duplicateComplaints || 0,
        withdrawnComplaints: summary.withdrawnComplaints || 0,
        highPriorityComplaints: summary.highPriorityComplaints || 0,
        openHighPriorityComplaints: summary.openHighPriorityComplaints || 0,
        activeSafetyAlerts: summary.activeSafetyAlerts || 0,
        totalEquipment,
        topEquipment: facet.topEquipment || [],
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { getStats };
