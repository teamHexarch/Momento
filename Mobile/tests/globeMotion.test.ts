import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arc, dragged, flightPlan, LAT_MAX } from '../src/events/globe/math.ts';
import { distanceM, fitZoom, flightMs, metersPerPixel } from '../src/events/geo.ts';

const near = (a: number, b: number, by = 1e-6) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);

test('a drag turns the globe up and down as readily as sideways, from the start (Audit #2 Issue 16)', () => {
  const r = 180 / Math.PI;   // one point is one degree
  const down = dragged(0, 0, 0, 10, r);
  near(down.lat, 10); near(down.lng, 0);
  const side = dragged(0, 0, 10, 0, r);
  near(side.lat, 0); near(side.lng, -10);
  const both = dragged(20, 30, -5, -5, r);
  near(both.lat, 15); near(both.lng, 35);
});

test('at a pole the globe stops just short, and turns straight back or sideways', () => {
  const r = 180 / Math.PI;
  const top = dragged(80, 0, 0, 50, r);
  assert.equal(top.lat, LAT_MAX);
  assert.ok(LAT_MAX < 90);
  near(dragged(top.lat, top.lng, 0, -30, r).lat, LAT_MAX - 30);   // back down at once
  near(dragged(top.lat, top.lng, 25, 0, r).lng, -25);   // and round
  assert.equal(dragged(-89, 0, 0, -400, r).lat, -LAT_MAX);
});

test('a drag moves the ground with the finger, whatever the zoom', () => {
  const small = dragged(0, 0, 0, 10, 100), big = dragged(0, 0, 0, 10, 400);
  near(small.lat, 4 * big.lat);
  assert.ok(Number.isFinite(dragged(0, 0, 10, 10, 0).lat));
});

test('how far round the globe a place is', () => {
  near(arc(10, 20, 10, 20), 0, 1e-4);
  near(arc(0, 0, 0, 90), 90, 1e-9);
  near(arc(0, 0, 0, 180), 180, 1e-6);
  near(arc(-37.8, 145, -37.8, 145 - 360), 0, 1e-4);
});

test('Follow me flies straight there from the view as it is, never first back out to the whole planet (Audit #2 Issue 17)', () => {
  const sizes = { rest: 140 };
  // at rest, nearby or far: no going out at all, and never long
  const close = flightPlan({ lat: -37, lng: 144, radius: 140 }, { lat: -37.8, lng: 145 }, sizes);
  assert.equal(close.dip, null);
  assert.ok(close.ms >= 600 && close.ms < 650);
  const far = flightPlan({ lat: 51, lng: 0, radius: 140 }, { lat: -37.8, lng: 145 }, sizes);
  assert.equal(far.dip, null);
  assert.ok(far.ms > close.ms && far.ms <= 1300);
  // zoomed in: a short way stays in; a long way eases back a little, never past the size at rest
  assert.equal(flightPlan({ lat: -37, lng: 144, radius: 600 }, { lat: -37.8, lng: 145 }, sizes).dip, null);
  const turned = flightPlan({ lat: 51, lng: 0, radius: 600 }, { lat: -37.8, lng: 145 }, sizes);
  assert.ok(turned.dip !== null && turned.dip >= sizes.rest && turned.dip < 600);
  assert.ok(turned.dip! >= 600 * 0.65 - 1e-9, 'eases back, it doesn’t zoom right out');
  assert.equal(flightPlan({ lat: 0, lng: 0, radius: 160 }, { lat: 0, lng: 170 }, sizes).dip, null, 'barely zoomed in: no dip');
});

test('the map’s move to a scan is short across a town and never long across the world', () => {
  assert.equal(flightMs(0), 450);
  assert.ok(flightMs(5000) < flightMs(500000));
  assert.ok(flightMs(20000000) <= 1350);
  assert.ok(flightMs(100, 9) > flightMs(100, 2), 'further in takes a little longer');
  assert.equal(flightMs(100, -30), 1350);
  const melbourne = { lat: -37.81, lng: 144.96 }, geelong = { lat: -38.15, lng: 144.36 };
  assert.ok(flightMs(distanceM(melbourne, geelong)) < 1000);
});

test('a scan’s circle fits the map at the zoom fitZoom gives', () => {
  for (const [lat, m] of [[0, 1000], [-37.8, 5000], [60, 500]]) {
    const z = fitZoom(lat, m, 232);
    near((2 * m) / metersPerPixel(lat, z), 232, 1e-6);
  }
});
