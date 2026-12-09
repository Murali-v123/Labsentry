/**
 * LabSentry Temporary Development Sample Data Service
 *
 * IMPORTANT:
 * This module provides in-memory / localStorage-backed sample data strictly
 * for frontend development and testing while Member 2's Express + MongoDB
 * backend is not yet connected. It is completely separate from production
 * database data and is only used when LabSentryConfig.DATA_MODE === 'sample'.
 */
(function (global) {
  'use strict';

  function daysAgoISO(days, hourOffset) {
    var d = new Date();
    d.setDate(d.getDate() - days);
    d.setHours(9 + (hourOffset || 0), 15, 0, 0);
    return d.toISOString();
  }

  function monthsAgoISO(months, dayOfMonth) {
    var d = new Date();
    d.setMonth(d.getMonth() - months);
    d.setDate(dayOfMonth || 12);
    d.setHours(11, 30, 0, 0);
    return d.toISOString();
  }

  function buildInitialDataset() {
    var equipment = [
      {
        equipmentId: 'LAB-101-PC-04',
        equipmentName: 'Dell OptiPlex 7090 Tower',
        equipmentType: 'Desktop Workstation',
        labNumber: 'Lab 101',
        purchaseDate: '2020-06-15',
        condition: 'Poor',
        previousRepairs: 4,
        maintenanceStatus: 'Needs Repair',
        estimatedRepairCost: 420,
        estimatedReplacementCost: 780,
        specs: 'Intel Core i7-10700, 16GB RAM, 512GB NVMe SSD',
        qrCodeId: 'QR-LAB-101-PC-04'
      },
      {
        equipmentId: 'LAB-102-PC-07',
        equipmentName: 'HP ProDesk 600 G6',
        equipmentType: 'Desktop Workstation',
        labNumber: 'Lab 102',
        purchaseDate: '2019-08-20',
        condition: 'Critical',
        previousRepairs: 5,
        maintenanceStatus: 'Replacement Review',
        estimatedRepairCost: 510,
        estimatedReplacementCost: 750,
        specs: 'Intel Core i5-10500, 16GB RAM, 500GB SSD',
        qrCodeId: 'QR-LAB-102-PC-07'
      },
      {
        equipmentId: 'LAB-201-PC-03',
        equipmentName: 'Lenovo ThinkCentre M70q',
        equipmentType: 'Desktop Workstation',
        labNumber: 'Lab 201',
        purchaseDate: '2023-02-10',
        condition: 'Fair',
        previousRepairs: 1,
        maintenanceStatus: 'Under Inspection',
        estimatedRepairCost: 140,
        estimatedReplacementCost: 690,
        specs: 'Intel Core i5-12400T, 16GB RAM, 512GB SSD',
        qrCodeId: 'QR-LAB-201-PC-03'
      },
      {
        equipmentId: 'LAB-101-SW-01',
        equipmentName: 'Cisco Catalyst 2960-X 24-Port',
        equipmentType: 'Network Switch',
        labNumber: 'Lab 101',
        purchaseDate: '2021-11-05',
        condition: 'Fair',
        previousRepairs: 2,
        maintenanceStatus: 'Under Inspection',
        estimatedRepairCost: 260,
        estimatedReplacementCost: 1200,
        specs: '24x Gigabit Ethernet, 4x SFP Uplinks',
        qrCodeId: 'QR-LAB-101-SW-01'
      },
      {
        equipmentId: 'LAB-202-PC-11',
        equipmentName: 'Dell OptiPlex 7010 SFF',
        equipmentType: 'Desktop Workstation',
        labNumber: 'Lab 202',
        purchaseDate: '2024-01-18',
        condition: 'Good',
        previousRepairs: 0,
        maintenanceStatus: 'Operational',
        estimatedRepairCost: 65,
        estimatedReplacementCost: 820,
        specs: 'Intel Core i5-13500, 16GB RAM, 512GB NVMe',
        qrCodeId: 'QR-LAB-202-PC-11'
      },
      {
        equipmentId: 'LAB-102-PRJ-01',
        equipmentName: 'Epson EB-X51 Lab Projector',
        equipmentType: 'Projector',
        labNumber: 'Lab 102',
        purchaseDate: '2020-01-12',
        condition: 'Poor',
        previousRepairs: 3,
        maintenanceStatus: 'Needs Repair',
        estimatedRepairCost: null,
        estimatedReplacementCost: null,
        specs: '3800 Lumens XGA, HDMI/VGA Ceiling Mount',
        qrCodeId: 'QR-LAB-102-PRJ-01'
      },
      {
        equipmentId: 'LAB-201-PC-09',
        equipmentName: 'Lenovo ThinkCentre M70q',
        equipmentType: 'Desktop Workstation',
        labNumber: 'Lab 201',
        purchaseDate: '2023-02-10',
        condition: 'Good',
        previousRepairs: 0,
        maintenanceStatus: 'Operational',
        estimatedRepairCost: 80,
        estimatedReplacementCost: 690,
        specs: 'Intel Core i5-12400T, 16GB RAM, 512GB SSD',
        qrCodeId: 'QR-LAB-201-PC-09'
      },
      {
        equipmentId: 'LAB-202-PC-02',
        equipmentName: 'Dell OptiPlex 7010 SFF',
        equipmentType: 'Desktop Workstation',
        labNumber: 'Lab 202',
        purchaseDate: '2024-01-18',
        condition: 'Good',
        previousRepairs: 1,
        maintenanceStatus: 'Operational',
        estimatedRepairCost: 50,
        estimatedReplacementCost: 820,
        specs: 'Intel Core i5-13500, 16GB RAM, 512GB NVMe',
        qrCodeId: 'QR-LAB-202-PC-02'
      }
    ];

    var complaints = [
      {
        complaintId: 'CMP-2026-0118',
        equipmentId: 'LAB-102-PC-07',
        labNumber: 'Lab 102',
        category: 'Electrical',
        description: 'Power strip beneath workstation sparking intermittently with burnt plastic smell when PC is powered on.',
        severity: 'Critical',
        safetyConcern: true,
        multipleUsersAffected: true,
        equipmentUnavailable: true,
        status: 'Pending',
        isDuplicate: false,
        isWithdrawn: false,
        imageUrl: 'assets/images/sample-power-hazard.svg',
        submittedBy: 'Student #CS24-08',
        createdAt: daysAgoISO(1, 1),
        resolvedAt: null,
        maintenanceNotes: [
          {
            note: 'Workstation isolated from wall socket pending electrical inspection.',
            addedBy: 'Lab Assistant',
            createdAt: daysAgoISO(1, 2)
          }
        ]
      },
      {
        complaintId: 'CMP-2026-0117',
        equipmentId: 'LAB-101-PC-04',
        labNumber: 'Lab 101',
        category: 'Hardware',
        description: 'System fails POST with SMART Bad NVMe boot drive fault; cannot boot into Windows or Ubuntu.',
        severity: 'Critical',
        safetyConcern: false,
        multipleUsersAffected: false,
        equipmentUnavailable: true,
        status: 'In Progress',
        isDuplicate: false,
        isWithdrawn: false,
        imageUrl: 'assets/images/sample-boot-error.svg',
        submittedBy: 'Student #CS23-41',
        createdAt: daysAgoISO(2, 2),
        resolvedAt: null,
        maintenanceNotes: [
          {
            note: 'Backed up lab image configuration. Replacement NVMe SSD requested.',
            addedBy: 'Arjun Nair',
            createdAt: daysAgoISO(2, 4)
          }
        ]
      },
      {
        complaintId: 'CMP-2026-0116',
        equipmentId: 'LAB-101-SW-01',
        labNumber: 'Lab 101',
        category: 'Network',
        description: 'Rack switch port group 9-16 dropping Ethernet link every 10 minutes, disconnecting half of Row B.',
        severity: 'Critical',
        safetyConcern: false,
        multipleUsersAffected: true,
        equipmentUnavailable: true,
        status: 'Pending',
        isDuplicate: false,
        isWithdrawn: false,
        imageUrl: null,
        submittedBy: 'Student #IT24-19',
        createdAt: daysAgoISO(3, 1),
        resolvedAt: null,
        maintenanceNotes: []
      },
      {
        complaintId: 'CMP-2026-0115',
        equipmentId: 'LAB-101-PC-04',
        labNumber: 'Lab 101',
        category: 'Hardware',
        description: 'CPU cooling fan rattling loudly and system thermal-throttling during compiler lab.',
        severity: 'Moderate',
        safetyConcern: false,
        multipleUsersAffected: false,
        equipmentUnavailable: true,
        status: 'Resolved',
        isDuplicate: false,
        isWithdrawn: false,
        imageUrl: null,
        submittedBy: 'Student #CS23-12',
        createdAt: daysAgoISO(9, 3),
        resolvedAt: daysAgoISO(7, 5),
        maintenanceNotes: [
          {
            note: 'Cleaned heatsink dust and re-seated fan header.',
            addedBy: 'Arjun Nair',
            createdAt: daysAgoISO(7, 5)
          }
        ]
      },
      {
        complaintId: 'CMP-2026-0114',
        equipmentId: 'LAB-102-PC-07',
        labNumber: 'Lab 102',
        category: 'Hardware',
        description: 'PSU shuts down unexpectedly under moderate GPU/IDE load.',
        severity: 'Moderate',
        safetyConcern: false,
        multipleUsersAffected: false,
        equipmentUnavailable: true,
        status: 'In Progress',
        isDuplicate: false,
        isWithdrawn: false,
        imageUrl: null,
        submittedBy: 'Student #EC24-03',
        createdAt: daysAgoISO(11, 2),
        resolvedAt: null,
        maintenanceNotes: []
      },
      {
        complaintId: 'CMP-2026-0113',
        equipmentId: 'LAB-201-PC-03',
        labNumber: 'Lab 201',
        category: 'Software',
        description: 'VS Code and Docker Desktop fail to launch due to corrupted WSL2 virtual disk permissions.',
        severity: 'Moderate',
        safetyConcern: false,
        multipleUsersAffected: false,
        equipmentUnavailable: false,
        status: 'Pending',
        isDuplicate: false,
        isWithdrawn: false,
        imageUrl: null,
        submittedBy: 'Student #CS25-27',
        createdAt: daysAgoISO(5, 3),
        resolvedAt: null,
        maintenanceNotes: []
      },
      {
        complaintId: 'CMP-2026-0112',
        equipmentId: 'LAB-101-PC-04',
        labNumber: 'Lab 101',
        category: 'Hardware',
        description: 'Front USB-A ports non-functional and DisplayPort flickers when cable is touched.',
        severity: 'Moderate',
        safetyConcern: false,
        multipleUsersAffected: false,
        equipmentUnavailable: false,
        status: 'Resolved',
        isDuplicate: false,
        isWithdrawn: false,
        imageUrl: null,
        submittedBy: 'Student #CS23-05',
        createdAt: daysAgoISO(16, 1),
        resolvedAt: daysAgoISO(14, 4),
        maintenanceNotes: [
          {
            note: 'Replaced DisplayPort cable; front I/O board still loose.',
            addedBy: 'Arjun Nair',
            createdAt: daysAgoISO(14, 4)
          }
        ]
      },
      {
        complaintId: 'CMP-2026-0111',
        equipmentId: 'LAB-102-PRJ-01',
        labNumber: 'Lab 102',
        category: 'Electrical',
        description: 'Projector lamp warning LED blinking red and unit powers off after 4 minutes during lecture.',
        severity: 'Moderate',
        safetyConcern: false,
        multipleUsersAffected: true,
        equipmentUnavailable: true,
        status: 'Pending',
        isDuplicate: false,
        isWithdrawn: false,
        imageUrl: null,
        submittedBy: 'Student #IT23-33',
        createdAt: daysAgoISO(6, 4),
        resolvedAt: null,
        maintenanceNotes: []
      },
      {
        complaintId: 'CMP-2026-0110',
        equipmentId: 'LAB-101-PC-04',
        labNumber: 'Lab 101',
        category: 'Software',
        description: 'Windows license activation prompt blocking exam kiosk mode.',
        severity: 'Minor',
        safetyConcern: false,
        multipleUsersAffected: false,
        equipmentUnavailable: false,
        status: 'Resolved',
        isDuplicate: false,
        isWithdrawn: false,
        imageUrl: null,
        submittedBy: 'Student #CS24-17',
        createdAt: daysAgoISO(22, 2),
        resolvedAt: daysAgoISO(21, 5),
        maintenanceNotes: [
          {
            note: 'Re-synced KMS client activation.',
            addedBy: 'Arjun Nair',
            createdAt: daysAgoISO(21, 5)
          }
        ]
      },
      {
        complaintId: 'CMP-2026-0109',
        equipmentId: 'LAB-102-PC-07',
        labNumber: 'Lab 102',
        category: 'Electrical',
        description: 'Monitor power cord loose at C13 socket causing intermittent screen blackouts.',
        severity: 'Minor',
        safetyConcern: true,
        multipleUsersAffected: false,
        equipmentUnavailable: false,
        status: 'Resolved',
        isDuplicate: false,
        isWithdrawn: false,
        imageUrl: null,
        submittedBy: 'Student #EC24-11',
        createdAt: daysAgoISO(19, 3),
        resolvedAt: daysAgoISO(18, 2),
        maintenanceNotes: [
          {
            note: 'Replaced frayed C13 AC cable.',
            addedBy: 'Arjun Nair',
            createdAt: daysAgoISO(18, 2)
          }
        ]
      },
      {
        complaintId: 'CMP-2026-0108',
        equipmentId: 'LAB-201-PC-03',
        labNumber: 'Lab 201',
        category: 'Software',
        description: 'Python 3.12 pip SSL certificate error inside lab proxy environment.',
        severity: 'Minor',
        safetyConcern: false,
        multipleUsersAffected: true,
        equipmentUnavailable: false,
        status: 'Resolved',
        isDuplicate: false,
        isWithdrawn: false,
        imageUrl: null,
        submittedBy: 'Student #CS25-02',
        createdAt: daysAgoISO(14, 1),
        resolvedAt: daysAgoISO(13, 6),
        maintenanceNotes: [
          {
            note: 'Installed campus root CA cert into pip config.',
            addedBy: 'Arjun Nair',
            createdAt: daysAgoISO(13, 6)
          }
        ]
      },
      {
        complaintId: 'CMP-2026-0107',
        equipmentId: 'LAB-202-PC-11',
        labNumber: 'Lab 202',
        category: 'Network',
        description: 'DNS resolution slow when pulling container registries from lab subnet.',
        severity: 'Minor',
        safetyConcern: false,
        multipleUsersAffected: false,
        equipmentUnavailable: false,
        status: 'Resolved',
        isDuplicate: false,
        isWithdrawn: false,
        imageUrl: null,
        submittedBy: 'Student #IT25-09',
        createdAt: daysAgoISO(10, 4),
        resolvedAt: daysAgoISO(9, 2),
        maintenanceNotes: [
          {
            note: 'Flushed DNS cache and verified gateway route.',
            addedBy: 'Arjun Nair',
            createdAt: daysAgoISO(9, 2)
          }
        ]
      },
      {
        complaintId: 'CMP-2026-0106',
        equipmentId: 'LAB-202-PC-02',
        labNumber: 'Lab 202',
        category: 'Hardware',
        description: 'Keyboard spacebar sticking intermittently.',
        severity: 'Minor',
        safetyConcern: false,
        multipleUsersAffected: false,
        equipmentUnavailable: false,
        status: 'Pending',
        isDuplicate: false,
        isWithdrawn: false,
        imageUrl: null,
        submittedBy: 'Student #CS25-44',
        createdAt: daysAgoISO(4, 2),
        resolvedAt: null,
        maintenanceNotes: []
      },
      {
        complaintId: 'CMP-2026-0105',
        equipmentId: 'LAB-201-PC-09',
        labNumber: 'Lab 201',
        category: 'Software',
        description: 'Duplicate ticket submitted by second lab partner for WSL2 permission issue.',
        severity: 'Minor',
        safetyConcern: false,
        multipleUsersAffected: false,
        equipmentUnavailable: false,
        status: 'Duplicate',
        isDuplicate: true,
        isWithdrawn: false,
        imageUrl: null,
        submittedBy: 'Student #CS25-28',
        createdAt: daysAgoISO(5, 4),
        resolvedAt: daysAgoISO(5, 5),
        maintenanceNotes: [
          {
            note: 'Marked as duplicate of CMP-2026-0113.',
            addedBy: 'Arjun Nair',
            createdAt: daysAgoISO(5, 5)
          }
        ]
      },
      {
        complaintId: 'CMP-2026-0104',
        equipmentId: 'LAB-201-PC-09',
        labNumber: 'Lab 201',
        category: 'Network',
        description: 'Ethernet cable was unplugged; student withdrew ticket after reconnecting.',
        severity: 'Minor',
        safetyConcern: false,
        multipleUsersAffected: false,
        equipmentUnavailable: false,
        status: 'Withdrawn',
        isDuplicate: false,
        isWithdrawn: true,
        imageUrl: null,
        submittedBy: 'Student #CS25-19',
        createdAt: daysAgoISO(8, 2),
        resolvedAt: daysAgoISO(8, 2),
        maintenanceNotes: []
      },
      // Historical complaints (older than 30 days) for monthly trends & lifetime tracking
      {
        complaintId: 'CMP-2026-0098',
        equipmentId: 'LAB-101-PC-04',
        labNumber: 'Lab 101',
        category: 'Hardware',
        description: 'RAM module seat fault caused BSOD memory management error.',
        severity: 'Critical',
        safetyConcern: false,
        multipleUsersAffected: false,
        equipmentUnavailable: true,
        status: 'Resolved',
        isDuplicate: false,
        isWithdrawn: false,
        imageUrl: null,
        submittedBy: 'Student #CS23-10',
        createdAt: monthsAgoISO(1, 14),
        resolvedAt: monthsAgoISO(1, 16),
        maintenanceNotes: [{ note: 'Replaced 8GB DDR4 DIMM.', addedBy: 'Arjun Nair', createdAt: monthsAgoISO(1, 16) }]
      },
      {
        complaintId: 'CMP-2026-0091',
        equipmentId: 'LAB-102-PC-07',
        labNumber: 'Lab 102',
        category: 'Electrical',
        description: 'Surge protector tripped during lab session.',
        severity: 'Moderate',
        safetyConcern: true,
        multipleUsersAffected: true,
        equipmentUnavailable: true,
        status: 'Resolved',
        isDuplicate: false,
        isWithdrawn: false,
        imageUrl: null,
        submittedBy: 'Student #EC23-07',
        createdAt: monthsAgoISO(2, 10),
        resolvedAt: monthsAgoISO(2, 11),
        maintenanceNotes: [{ note: 'Reset breaker and tested load.', addedBy: 'Arjun Nair', createdAt: monthsAgoISO(2, 11) }]
      },
      {
        complaintId: 'CMP-2026-0084',
        equipmentId: 'LAB-101-SW-01',
        labNumber: 'Lab 101',
        category: 'Network',
        description: 'VLAN trunk mismatch after firmware upgrade.',
        severity: 'Moderate',
        safetyConcern: false,
        multipleUsersAffected: true,
        equipmentUnavailable: false,
        status: 'Resolved',
        isDuplicate: false,
        isWithdrawn: false,
        imageUrl: null,
        submittedBy: 'Student #IT23-14',
        createdAt: monthsAgoISO(3, 18),
        resolvedAt: monthsAgoISO(3, 19),
        maintenanceNotes: [{ note: 'Restored trunk VLAN config.', addedBy: 'Arjun Nair', createdAt: monthsAgoISO(3, 19) }]
      },
      {
        complaintId: 'CMP-2026-0076',
        equipmentId: 'LAB-102-PRJ-01',
        labNumber: 'Lab 102',
        category: 'Hardware',
        description: 'HDMI wall plate signal dropout.',
        severity: 'Moderate',
        safetyConcern: false,
        multipleUsersAffected: true,
        equipmentUnavailable: false,
        status: 'Resolved',
        isDuplicate: false,
        isWithdrawn: false,
        imageUrl: null,
        submittedBy: 'Student #IT23-02',
        createdAt: monthsAgoISO(4, 9),
        resolvedAt: monthsAgoISO(4, 11),
        maintenanceNotes: [{ note: 'Crimped new HDMI keystone.', addedBy: 'Arjun Nair', createdAt: monthsAgoISO(4, 11) }]
      },
      {
        complaintId: 'CMP-2026-0065',
        equipmentId: 'LAB-202-PC-02',
        labNumber: 'Lab 202',
        category: 'Software',
        description: 'MATLAB toolbox license server timeout.',
        severity: 'Minor',
        safetyConcern: false,
        multipleUsersAffected: true,
        equipmentUnavailable: false,
        status: 'Resolved',
        isDuplicate: false,
        isWithdrawn: false,
        imageUrl: null,
        submittedBy: 'Student #EC24-22',
        createdAt: monthsAgoISO(5, 20),
        resolvedAt: monthsAgoISO(5, 21),
        maintenanceNotes: [{ note: 'Updated FlexLM port.', addedBy: 'Arjun Nair', createdAt: monthsAgoISO(5, 21) }]
      }
    ];

    return {
      isSampleData: true,
      equipment: equipment,
      complaints: complaints
    };
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function loadState() {
    var key = global.LabSentryConfig.SAMPLE_STATE_KEY;
    try {
      var raw = global.localStorage.getItem(key);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.complaints) && Array.isArray(parsed.equipment)) {
          return parsed;
        }
      }
    } catch (e) {
      // Fallback to fresh dataset
    }
    var fresh = buildInitialDataset();
    saveState(fresh);
    return fresh;
  }

  function saveState(state) {
    var key = global.LabSentryConfig.SAMPLE_STATE_KEY;
    try {
      global.localStorage.setItem(key, JSON.stringify(state));
    } catch (e) {
      // Ignore storage quota errors in restricted environments
    }
  }

  function resetState() {
    var fresh = buildInitialDataset();
    saveState(fresh);
    return clone(fresh);
  }

  global.LabSentrySampleData = {
    getAllComplaints: function () {
      return clone(loadState().complaints);
    },
    getComplaintById: function (id) {
      var list = loadState().complaints;
      var found = list.find(function (c) {
        return c.complaintId === id || c._id === id;
      });
      return found ? clone(found) : null;
    },
    updateComplaintStatus: function (id, payload) {
      var state = loadState();
      var idx = state.complaints.findIndex(function (c) {
        return c.complaintId === id || c._id === id;
      });
      if (idx === -1) {
        return null;
      }
      var target = state.complaints[idx];
      if (payload.status) {
        target.status = payload.status;
        if (payload.status === 'Resolved' && !target.resolvedAt) {
          target.resolvedAt = new Date().toISOString();
        } else if (payload.status !== 'Resolved') {
          target.resolvedAt = null;
        }
      }
      if (payload.note && String(payload.note).trim()) {
        if (!Array.isArray(target.maintenanceNotes)) {
          target.maintenanceNotes = [];
        }
        target.maintenanceNotes.unshift({
          note: String(payload.note).trim(),
          addedBy: payload.updatedBy || 'Lab Admin (Dev)',
          createdAt: new Date().toISOString()
        });
      }
      if (payload.severity) target.severity = payload.severity;
      if (typeof payload.safetyConcern === 'boolean') target.safetyConcern = payload.safetyConcern;
      if (typeof payload.multipleUsersAffected === 'boolean') target.multipleUsersAffected = payload.multipleUsersAffected;
      if (typeof payload.equipmentUnavailable === 'boolean') target.equipmentUnavailable = payload.equipmentUnavailable;

      saveState(state);
      return clone(target);
    },
    getAllEquipment: function () {
      return clone(loadState().equipment);
    },
    getEquipmentById: function (equipmentId) {
      var list = loadState().equipment;
      var found = list.find(function (e) {
        return e.equipmentId === equipmentId || e._id === equipmentId;
      });
      return found ? clone(found) : null;
    },
    getEquipmentComplaints: function (equipmentId) {
      return clone(
        loadState().complaints.filter(function (c) {
          return c.equipmentId === equipmentId;
        })
      );
    },
    resetSampleData: resetState
  };
})(window);
