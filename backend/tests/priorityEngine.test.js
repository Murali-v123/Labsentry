const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const { calculatePriority: backendCalc } = require('../utils/priorityEngine');

function loadMember3PriorityEngine() {
  const filePath = path.resolve(
    __dirname,
    '..',
    '..',
    'frontend',
    'admin',
    'js',
    'priorityEngine.js'
  );
  const code = fs.readFileSync(filePath, 'utf8');
  const sandbox = { window: {} };
  vm.runInNewContext(code, sandbox);
  return sandbox.window.LabSentryPriorityEngine;
}

describe('Priority Engine Parity & Test Vectors', () => {
  const m3Engine = loadMember3PriorityEngine();

  const vectors = [
    {
      name: 'Critical + all flags = 100 High',
      input: {
        severity: 'Critical',
        safetyConcern: true,
        multipleUsersAffected: true,
        equipmentUnavailable: true,
      },
      expectedScore: 100,
      expectedLevel: 'High',
    },
    {
      name: 'Minor + safety = 40 Medium',
      input: {
        severity: 'Minor',
        safetyConcern: true,
        multipleUsersAffected: false,
        equipmentUnavailable: false,
      },
      expectedScore: 40,
      expectedLevel: 'Medium',
    },
    {
      name: 'Moderate + unavailable = 40 Medium',
      input: {
        severity: 'Moderate',
        safetyConcern: false,
        multipleUsersAffected: false,
        equipmentUnavailable: true,
      },
      expectedScore: 40,
      expectedLevel: 'Medium',
    },
    {
      name: 'Minor only = 10 Low',
      input: {
        severity: 'Minor',
        safetyConcern: false,
        multipleUsersAffected: false,
        equipmentUnavailable: false,
      },
      expectedScore: 10,
      expectedLevel: 'Low',
    },
    {
      name: 'Moderate + all flags = 85 High',
      input: {
        severity: 'Moderate',
        safetyConcern: true,
        multipleUsersAffected: true,
        equipmentUnavailable: true,
      },
      expectedScore: 85,
      expectedLevel: 'High',
    },
  ];

  for (const v of vectors) {
    it(v.name, () => {
      const bRes = backendCalc(v.input);
      const fRes = m3Engine.calculatePriority(v.input);

      assert.equal(bRes.score, v.expectedScore);
      assert.equal(bRes.level, v.expectedLevel);
      assert.equal(fRes.score, v.expectedScore);
      assert.equal(fRes.level, v.expectedLevel);
      assert.equal(bRes.safetyAlert, fRes.safetyAlert);
    });
  }
});
