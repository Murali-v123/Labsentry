/**
 * LabSentry Member 1 - Equipment Registry & Validation Helpers
 *
 * Canonical 8 laboratory assets matching Member 3's sampleData.js and backend seed.
 * Every equipmentId must be unique and match ^[A-Z0-9][A-Z0-9_-]{2,39}$.
 */

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.LABSENTRY_EQUIPMENT = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const EQUIPMENT_ID_PATTERN = /^[A-Z0-9][A-Z0-9_-]{2,39}$/;

  const EQUIPMENT_LIST = [
    {
      equipmentId: 'LAB-101-PC-04',
      computerName: 'Dell OptiPlex 7090 Tower',
      labName: 'Lab 101',
    },
    {
      equipmentId: 'LAB-102-PC-07',
      computerName: 'HP ProDesk 600 G6',
      labName: 'Lab 102',
    },
    {
      equipmentId: 'LAB-201-PC-03',
      computerName: 'Lenovo ThinkCentre M70q',
      labName: 'Lab 201',
    },
    {
      equipmentId: 'LAB-101-SW-01',
      computerName: 'Cisco Catalyst 2960-X 24-Port',
      labName: 'Lab 101',
    },
    {
      equipmentId: 'LAB-202-PC-11',
      computerName: 'Dell OptiPlex 7010 SFF',
      labName: 'Lab 202',
    },
    {
      equipmentId: 'LAB-102-PRJ-01',
      computerName: 'Epson EB-X51 Lab Projector',
      labName: 'Lab 102',
    },
    {
      equipmentId: 'LAB-201-PC-09',
      computerName: 'Lenovo ThinkCentre M70q',
      labName: 'Lab 201',
    },
    {
      equipmentId: 'LAB-202-PC-02',
      computerName: 'Dell OptiPlex 7010 SFF',
      labName: 'Lab 202',
    },
  ];

  function normalizeEquipmentId(equipmentId) {
    return String(equipmentId || '').trim().toUpperCase();
  }

  function isValidEquipmentIdFormat(equipmentId) {
    return EQUIPMENT_ID_PATTERN.test(normalizeEquipmentId(equipmentId));
  }

  function validateEquipmentList(list = EQUIPMENT_LIST) {
    if (!Array.isArray(list) || list.length === 0) {
      throw new Error('Equipment list must be a non-empty array.');
    }

    const seenIds = new Set();

    for (let index = 0; index < list.length; index += 1) {
      const item = list[index];
      if (!item || typeof item !== 'object') {
        throw new Error(`Equipment entry at index ${index} must be an object.`);
      }

      const normalizedId = normalizeEquipmentId(item.equipmentId);
      const computerName = String(item.computerName || '').trim();
      const labName = String(item.labName || '').trim();

      if (!normalizedId) {
        throw new Error(`Equipment entry at index ${index} is missing equipmentId.`);
      }

      if (!EQUIPMENT_ID_PATTERN.test(normalizedId)) {
        throw new Error(
          `Invalid equipmentId "${item.equipmentId}" at index ${index}.`
        );
      }

      if (seenIds.has(normalizedId)) {
        throw new Error(
          `Duplicate Equipment ID detected: "${normalizedId}". Every computer must have a unique Equipment ID.`
        );
      }
      seenIds.add(normalizedId);

      if (!computerName) {
        throw new Error(`Equipment "${normalizedId}" is missing computerName.`);
      }

      if (!labName) {
        throw new Error(`Equipment "${normalizedId}" is missing labName.`);
      }
    }

    return true;
  }

  function getAllEquipment() {
    validateEquipmentList(EQUIPMENT_LIST);
    return EQUIPMENT_LIST.map((item) => ({
      equipmentId: normalizeEquipmentId(item.equipmentId),
      computerName: String(item.computerName).trim(),
      labName: String(item.labName).trim(),
    }));
  }

  function findEquipmentById(equipmentId) {
    const normalizedId = normalizeEquipmentId(equipmentId);
    if (!normalizedId) return null;
    return (
      getAllEquipment().find((item) => item.equipmentId === normalizedId) || null
    );
  }

  return {
    EQUIPMENT_ID_PATTERN,
    EQUIPMENT_LIST,
    normalizeEquipmentId,
    isValidEquipmentIdFormat,
    validateEquipmentList,
    getAllEquipment,
    findEquipmentById,
  };
});
