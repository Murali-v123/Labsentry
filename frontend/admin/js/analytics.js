(function (global) {
  'use strict';

  var charts = {};

  function destroyChart(key) {
    if (charts[key]) {
      charts[key].destroy();
      delete charts[key];
    }
  }

  function computeAverageResolutionHours(complaints) {
    var durations = [];
    complaints.forEach(function (c) {
      if (c.status === 'Resolved' && c.createdAt && c.resolvedAt) {
        var start = new Date(c.createdAt).getTime();
        var end = new Date(c.resolvedAt).getTime();
        if (!isNaN(start) && !isNaN(end) && end >= start) {
          durations.push((end - start) / (1000 * 60 * 60));
        }
      }
    });
    if (!durations.length) return null;
    var sum = durations.reduce(function (acc, val) {
      return acc + val;
    }, 0);
    return {
      avgHours: sum / durations.length,
      sampleCount: durations.length
    };
  }

  function renderKpis(complaints, failureList, recommendations) {
    var sortedByTotal = failureList.slice().sort(function (a, b) {
      return b.totalComplaints - a.totalComplaints;
    });
    var topEq = sortedByTotal[0];
    document.getElementById('insightTopEquipment').textContent = topEq ? topEq.equipmentId : 'None';
    document.getElementById('insightTopEquipmentSub').textContent = topEq
      ? topEq.totalComplaints + ' genuine complaints (' + topEq.complaintsLast30Days + ' in 30d)'
      : 'No data';

    var catCounts = {};
    complaints.forEach(function (c) {
      if (c.isDuplicate || c.isWithdrawn || c.status === 'Duplicate' || c.status === 'Withdrawn') return;
      catCounts[c.category] = (catCounts[c.category] || 0) + 1;
    });
    var topCat = Object.keys(catCounts).sort(function (a, b) {
      return catCounts[b] - catCounts[a];
    })[0];
    document.getElementById('insightTopCategory').textContent = topCat || 'None';
    document.getElementById('insightTopCategorySub').textContent = topCat
      ? catCounts[topCat] + ' genuine complaint(s)'
      : 'No data';

    var repeatedCount = failureList.filter(function (f) {
      return f.isRepeatedFailure;
    }).length;
    var inspectOrReviewCount = recommendations.filter(function (r) {
      return r.recommendation !== 'Continue Monitoring';
    }).length;
    document.getElementById('insightRepeatedCount').textContent =
      repeatedCount + ' (' + inspectOrReviewCount + ' need action)';

    var resStats = computeAverageResolutionHours(complaints);
    if (resStats) {
      var hrs = resStats.avgHours;
      var label = hrs >= 24 ? (hrs / 24).toFixed(1) + ' days' : hrs.toFixed(1) + ' hrs';
      document.getElementById('insightAvgResolution').textContent = label;
      document.getElementById('insightAvgResolutionSub').textContent =
        'Across ' + resStats.sampleCount + ' resolved complaint(s)';
    } else {
      document.getElementById('insightAvgResolution').textContent = 'N/A';
      document.getElementById('insightAvgResolutionSub').textContent = 'No resolved timestamps yet';
    }
  }

  function renderCharts(complaints, failureList) {
    if (!global.Chart) return;

    destroyChart('failureComp');
    var top6 = failureList.slice(0, 6);
    charts.failureComp = new global.Chart(document.getElementById('failureComparisonChart'), {
      type: 'bar',
      data: {
        labels: top6.map(function (f) {
          return f.equipmentId;
        }),
        datasets: [
          {
            label: 'Last 30 Days',
            data: top6.map(function (f) {
              return f.complaintsLast30Days;
            }),
            backgroundColor: '#ef4444',
            borderRadius: 4
          },
          {
            label: 'All-Time Genuine',
            data: top6.map(function (f) {
              return f.totalComplaints;
            }),
            backgroundColor: '#3b82f6',
            borderRadius: 4
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
      }
    });

    destroyChart('trends');
    var now = new Date();
    var buckets = [];
    for (var i = 5; i >= 0; i -= 1) {
      var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      var key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
      buckets.push({
        key: key,
        label: d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' }),
        count: 0
      });
    }
    complaints.forEach(function (c) {
      var dt = new Date(c.createdAt || '');
      if (isNaN(dt.getTime())) return;
      var k = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0');
      buckets.forEach(function (b) {
        if (b.key === k) b.count += 1;
      });
    });

    charts.trends = new global.Chart(document.getElementById('insightsTrendChart'), {
      type: 'line',
      data: {
        labels: buckets.map(function (b) {
          return b.label;
        }),
        datasets: [
          {
            label: 'Monthly Complaints',
            data: buckets.map(function (b) {
              return b.count;
            }),
            borderColor: '#0ea5e9',
            backgroundColor: 'rgba(14, 165, 233, 0.14)',
            tension: 0.3,
            fill: true
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
      }
    });
  }

  function renderFailureTable(failureList) {
    var wrap = document.getElementById('failureAnalysisTableWrap');
    var ui = global.LabSentryUI;

    if (!failureList.length) {
      wrap.innerHTML = '<div class="text-center py-4 text-muted">No failure data available.</div>';
      return;
    }

    var rows = failureList
      .map(function (f) {
        return (
          '<tr>' +
          '<td><a class="text-decoration-none fw-semibold" href="equipment.html?id=' +
          encodeURIComponent(f.equipmentId) +
          '"><code>' +
          ui.escapeHtml(f.equipmentId) +
          '</code></a></td>' +
          '<td>' + ui.escapeHtml(f.labNumber) + '</td>' +
          '<td>' + f.totalComplaints + '</td>' +
          '<td><strong>' + f.complaintsLast30Days + '</strong></td>' +
          '<td>' + ui.escapeHtml(f.mostCommonCategory) + '</td>' +
          '<td class="small">' + ui.escapeHtml(ui.formatDate(f.lastComplaintDate)) + '</td>' +
          '<td>' + ui.failureBadgeHtml(f.classification) + '</td>' +
          '</tr>'
        );
      })
      .join('');

    wrap.innerHTML =
      '<table class="table table-hover align-middle ls-table mb-0">' +
      '<thead><tr>' +
      '<th>Equipment ID</th>' +
      '<th>Lab</th>' +
      '<th>Total Genuine</th>' +
      '<th>Last 30 Days</th>' +
      '<th>Top Category</th>' +
      '<th>Last Complaint</th>' +
      '<th>Classification</th>' +
      '</tr></thead>' +
      '<tbody>' + rows + '</tbody></table>';
  }

  function renderRecommendationsTable(rowsData) {
    var wrap = document.getElementById('recommendationsTableWrap');
    var ui = global.LabSentryUI;

    if (!rowsData.length) {
      wrap.innerHTML = '<div class="text-center py-4 text-muted">No equipment available for evaluation.</div>';
      return;
    }

    var priorityOrder = {
      'Review for Replacement': 4,
      'Recommend Repair': 3,
      'Schedule Inspection': 2,
      'Continue Monitoring': 1
    };

    var sorted = rowsData.slice().sort(function (a, b) {
      return (priorityOrder[b.rec.recommendation] || 0) - (priorityOrder[a.rec.recommendation] || 0);
    });

    var rows = sorted
      .map(function (item) {
        var eq = item.eq;
        var rec = item.rec;
        var costText =
          rec.repairCost !== null && rec.replacementCost !== null
            ? ui.formatCurrency(rec.repairCost) + ' / ' + ui.formatCurrency(rec.replacementCost)
            : 'Cost N/A';
        return (
          '<tr>' +
          '<td><a class="text-decoration-none fw-semibold" href="equipment.html?id=' +
          encodeURIComponent(eq.equipmentId) +
          '"><code>' + ui.escapeHtml(eq.equipmentId) + '</code></a></td>' +
          '<td>' + (rec.ageYears !== null ? rec.ageYears + ' yrs' : 'N/A') + '</td>' +
          '<td>' + ui.escapeHtml(eq.condition) + '</td>' +
          '<td>' + ui.escapeHtml(String(eq.previousRepairs)) + '</td>' +
          '<td class="small text-nowrap">' + ui.escapeHtml(costText) + '</td>' +
          '<td>' + ui.recommendationBadgeHtml(rec.recommendation) + '</td>' +
          '<td class="small">' + ui.escapeHtml(rec.explanation) + '</td>' +
          '</tr>'
        );
      })
      .join('');

    wrap.innerHTML =
      '<table class="table table-hover align-middle ls-table mb-0">' +
      '<thead><tr>' +
      '<th>Equipment ID</th>' +
      '<th>Age</th>' +
      '<th>Condition</th>' +
      '<th>Prev. Repairs</th>' +
      '<th>Repair / Replace</th>' +
      '<th>Recommendation</th>' +
      '<th>Explanation</th>' +
      '</tr></thead>' +
      '<tbody>' + rows + '</tbody></table>';
  }

  function loadAnalytics() {
    var errBanner = document.getElementById('analyticsErrorBanner');
    errBanner.innerHTML = '';

    Promise.all([global.LabSentryAPI.getComplaints(), global.LabSentryAPI.getEquipment()])
      .then(function (results) {
        var complaints = results[0].items;
        var equipmentList = results[1].items;

        var failureList = global.LabSentryFailureDetection.analyzeEquipmentFailures(
          complaints,
          equipmentList,
          global.LabSentryConfig.FAILURE_WINDOW_DAYS
        );

        var failureMap = {};
        failureList.forEach(function (f) {
          failureMap[f.equipmentId] = f;
        });

        var recRows = equipmentList.map(function (eq) {
          var f = failureMap[eq.equipmentId];
          var rec = global.LabSentryMaintenanceRecommendation.evaluateEquipment(eq, f);
          return { eq: eq, rec: rec };
        });

        renderKpis(
          complaints,
          failureList,
          recRows.map(function (r) {
            return r.rec;
          })
        );
        renderCharts(complaints, failureList);
        renderFailureTable(failureList);
        renderRecommendationsTable(recRows);
        global.LabSentryUI.populateNotifications(complaints, equipmentList);
      })
      .catch(function (err) {
        errBanner.innerHTML =
          '<div class="alert alert-danger d-flex justify-content-between align-items-center" role="alert">' +
          '<div><strong>Failed to load insights:</strong> ' +
          global.LabSentryUI.escapeHtml(err.message) +
          '</div>' +
          '<button class="btn btn-sm btn-outline-danger" id="retryAnalyticsBtn">Retry</button>' +
          '</div>';
        var retry = document.getElementById('retryAnalyticsBtn');
        if (retry) retry.addEventListener('click', loadAnalytics);
      });
  }

  document.addEventListener('DOMContentLoaded', function () {
    var user = global.LabSentryUI.initLayout({
      activeNav: 'analytics',
      pageTitle: 'Maintenance Insights'
    });
    if (!user) return;
    loadAnalytics();
  });
})(window);
