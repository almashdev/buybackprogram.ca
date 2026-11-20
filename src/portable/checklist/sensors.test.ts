import test from 'node:test';
import assert from 'node:assert/strict';
import { caps, frameAlive, lensName, loudness, turn } from './sensors.ts';

const f = () => undefined;
test('Android Chrome runs every test by itself', () => {
  const c = caps({ navigator: { vibrate: f, getBattery: f, geolocation: {}, mediaDevices: { getUserMedia: f, enumerateDevices: f }, maxTouchPoints: 5, bluetooth: {}, connection: {} }, DeviceMotionEvent: f, DeviceOrientationEvent: f, NDEFReader: f, MediaRecorder: f, AudioContext: f });
  assert.deepEqual([c.touch, c.vibration, c.charging, c.nfc, c.motion, c.gps, c.camera, c.mic, c.record, c.network], Array(10).fill('auto'));
  assert.equal(c.motionNeedsTap, false);
});
test('iOS Safari asks the person where it has no API, and asks leave for motion', () => {
  const dm = Object.assign(f, { requestPermission: f });
  const c = caps({ navigator: { geolocation: {}, mediaDevices: { getUserMedia: f, enumerateDevices: f }, maxTouchPoints: 5 }, DeviceMotionEvent: dm, DeviceOrientationEvent: dm, MediaRecorder: f, webkitAudioContext: f });
  assert.deepEqual([c.vibration, c.charging, c.nfc, c.light, c.network, c.bluetooth], Array(6).fill('ask'));
  assert.deepEqual([c.touch, c.motion, c.compass, c.gps, c.camera, c.mic, c.tone], Array(7).fill('auto'));
  assert.equal(c.motionNeedsTap, true);
});
test('a browser with nothing still gets a question for every test', () => {
  assert.ok(Object.entries(caps({})).every(([k, v]) => (k === 'motionNeedsTap' ? v === false : v === 'ask')));
});
test('sound, picture, compass and lens helpers', () => {
  assert.equal(loudness([128, 128, 128]), 0);
  assert.ok(loudness([255, 0, 255, 0]) > 0.9);
  assert.equal(frameAlive(new Uint8Array(64)), false);
  assert.equal(frameAlive(Uint8Array.from({ length: 64 }, () => 200)), false);
  assert.equal(frameAlive(Uint8Array.from({ length: 64 }, (_, i) => (i * 37) % 255)), true);
  assert.equal(turn(350, 20), 30);
  assert.equal(turn(10, 200), 170);
  assert.equal(lensName('Back Ultra Wide Camera', 1), 'Ultra wide lens');
  assert.equal(lensName('Back Telephoto Camera', 2), 'Telephoto lens');
  assert.equal(lensName('Back Camera', 0), 'Main lens');
  assert.equal(lensName('camera2 3, facing back', 3), 'Back lens 4');
});
