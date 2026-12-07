import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultBusinessProfile,
  DEFAULT_BUSINESS_NAME,
  getIndustryPreset,
  INDUSTRY_PRESETS,
  isValidIndustryPresetId,
  resolveBusinessProfile,
} from './industryPresets.ts';

test('INDUSTRY_PRESETS defines general, fnb, logistics, retail, and project presets cleanly', () => {
  const ids = INDUSTRY_PRESETS.map((p) => p.id);
  assert.deepEqual(ids, ['general', 'fnb', 'logistics', 'retail', 'project']);

  for (const preset of INDUSTRY_PRESETS) {
    assert.ok(preset.label.length >= 3);
    assert.ok(preset.unitLabel.length >= 2);
    assert.ok(preset.assetLabel.length >= 2);
    assert.ok(preset.assetCodeLabel.length >= 2);
    assert.ok(preset.starterCategories.length >= 4);
    assert.ok(preset.starterDepartments.length >= 2);

    const catCodes = new Set(preset.starterCategories.map((c) => c.code));
    assert.equal(
      catCodes.size,
      preset.starterCategories.length,
      `Duplicate category code in preset ${preset.id}`
    );
  }
});

test('FnB preset uses Outlet label and disables asset/vehicle tracking by default', () => {
  const fnb = createDefaultBusinessProfile('fnb', 'Kopi Nusantara');
  assert.equal(fnb.companyName, 'Kopi Nusantara');
  assert.equal(fnb.industryPreset, 'fnb');
  assert.equal(fnb.unitLabel, 'Outlet');
  assert.equal(fnb.assetTrackingEnabled, false);
  assert.equal(fnb.assetLabel, 'Peralatan / Kurir');
});

test('Logistics preset enables asset tracking with Armada & Truk labels', () => {
  const log = getIndustryPreset('logistics');
  assert.equal(log.assetTrackingEnabled, true);
  assert.equal(log.assetLabel, 'Armada & Truk');
  assert.equal(log.assetCodeLabel, 'Nomor Polisi');
});

test('resolveBusinessProfile safely falls back on null/legacy payloads', () => {
  const fallback = resolveBusinessProfile(undefined);
  assert.equal(fallback.companyName, DEFAULT_BUSINESS_NAME);
  assert.equal(fallback.industryPreset, 'general');
  assert.equal(fallback.unitLabel, 'Divisi');
  assert.equal(fallback.assetTrackingEnabled, false);

  const partial = resolveBusinessProfile({
    industryPreset: 'fnb',
    companyName: '  Resto Sedap  ',
    assetTrackingEnabled: true,
  });
  assert.equal(partial.companyName, 'Resto Sedap');
  assert.equal(partial.unitLabel, 'Outlet');
  assert.equal(partial.assetTrackingEnabled, true);

  assert.equal(isValidIndustryPresetId('fnb'), true);
  assert.equal(isValidIndustryPresetId('unknown-sector'), false);
});
