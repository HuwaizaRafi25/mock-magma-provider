const assert = require('node:assert/strict');
const { test } = require('node:test');
const { KINDS, activeDrills, createDrill, panelHtml, parsePlace } = require('./simulasi');

test('place is read from coordinates and from Google Maps links', () => {
  const expected = { lat: -7.25, lon: 112.75 };
  for (const text of [
    '-7.25, 112.75',
    '-7.25 112.75',
    'https://www.google.com/maps/@-7.25,112.75,15z',
    'https://maps.google.com/?q=-7.25,112.75',
    'https://www.google.com/maps/place/X/@-7.1,112.1,15z/data=!3d-7.25!4d112.75',
  ]) {
    assert.deepEqual(parsePlace(text), expected, text);
  }
});

test('unreadable places and places outside Indonesia are refused', () => {
  for (const text of ['', 'Surabaya', '51.5, 0.1', '-7.25', null]) assert.equal(parsePlace(text), null);
});

test('every kind can be created near the place and then expires', () => {
  const now = Date.parse('2026-12-13T10:00:00Z');
  for (const jenis of Object.keys(KINDS)) {
    const drill = createDrill({ jenis, lat: -7.25, lon: 112.75 }, now);
    assert.ok(Math.abs(drill.lat + 7.25) < 0.6 && drill.lon === 112.75);
    assert.equal(activeDrills([drill], now + 60_000).length, 1);
    assert.equal(activeDrills([drill], now + 11 * 60_000).length, 0);
  }
  assert.equal(createDrill({ jenis: 'constructor', lat: 0, lon: 110 }), null);
});

test('messages shown in the panel are escaped', () => {
  assert.ok(!panelHtml([], '<script>x</script>').includes('<script>x'));
});
