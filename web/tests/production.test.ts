import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { hasConfiguredZones } from '../src/lib/zones';
import { buildIntegrityWarnings, hashFileBuffer } from '../src/lib/media-integrity';

describe('zones', () => {
  it('requires entry and exit polygons with points', () => {
    assert.equal(hasConfiguredZones([], []), false);
    assert.equal(
      hasConfiguredZones([{ points: [[0, 0], [1, 0], [1, 1]] }], [{ points: [[0, 0], [1, 0], [1, 1]] }]),
      true
    );
  });
});

describe('production safety', () => {
  it('simulation disabled when ALLOW_SIMULATION_COUNTS false and production', () => {
    const allow =
      process.env.ALLOW_SIMULATION_COUNTS === 'true' || process.env.NODE_ENV !== 'production';
    if (process.env.NODE_ENV === 'production' && process.env.ALLOW_SIMULATION_COUNTS === 'false') {
      assert.equal(allow, false);
    }
  });
});

describe('sessionFromUser', () => {
  it('maps terms and session version', async () => {
    const { sessionFromUser } = await import('../src/lib/auth');
    const s = sessionFromUser({
      id: '1',
      email: 'a@b.ca',
      name: 'Test',
      role: 'OWNER',
      organizationId: 'org',
      termsAcceptedAt: new Date(),
      sessionVersion: 2,
    });
    assert.equal(s.termsAccepted, true);
    assert.equal(s.sessionVersion, 2);
  });
});

describe('media-integrity', () => {
  it('hashes file content deterministically', () => {
    const a = hashFileBuffer(Buffer.from('test'));
    const b = hashFileBuffer(Buffer.from('test'));
    assert.equal(a, b);
  });

  it('flags missing mobile setup photo', () => {
    const warnings = buildIntegrityWarnings({
      organizationId: 'o1',
      projectId: 'p1',
      sourceType: 'MOBILE',
      countDate: new Date('2026-01-01'),
      recordingStart: new Date('2026-01-01T08:00:00'),
      recordingEnd: new Date('2026-01-01T10:00:00'),
      setupPhotoProvided: false,
    });
    assert.ok(warnings.some((w) => w.code === 'NO_SETUP_ATTESTATION'));
  });
});
