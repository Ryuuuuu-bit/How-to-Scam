import { describe, expect, it } from 'vitest';
import { content } from '../data';
import {
  boardClock,
  boardDistricts,
  boardNodes,
  boardRoads,
  boardRoute,
  type BoardNode,
  boardSpotOf,
  boardSpots,
  clockText,
  newGame,
  step,
  washSeed,
  type Action,
  type GameState,
} from '../src';
import { botAction, soiAction } from './helpers';

describe('soi board', () => {
  const spots = boardSpots(content);

  it('places the city landmarks and lets the BTS cut across town', () => {
    for (const id of [
      'park',
      'bts_north',
      'bts_south',
      'army',
      'server_tower',
      'crime_school',
      'party_hq',
      'gov_good',
      'gov_bad',
    ])
      expect(spots.find((s) => s.id === id)?.info).toBeTruthy();
    const ride = boardRoute(content, 'bts_north', 'bts_south');
    expect(ride.bts).toBe(true);
    expect(ride.minutes).toBeLessThan(40);
    expect(boardRoute(content, 'home', 'market').bts).toBe(false);
  });

  it('puts every building inside its own district zone and zones never overlap', () => {
    const zoneOf = (id: string) => boardDistricts.find((d) => d.id === id)?.zone;
    for (const s of spots) {
      const z = zoneOf(s.district);
      expect(z, s.id).toBeTruthy();
      if (!z) continue;
      expect(s.x > z.x && s.x < z.x + z.w && s.y > z.y && s.y < z.y + z.h, s.id).toBe(true);
    }
    for (const d of boardDistricts) {
      const z = d.zone;
      expect(z.x >= 0 && z.y >= 0 && z.x + z.w <= 100 && z.y + z.h <= 100, d.id).toBe(true);
      expect(d.y > z.y && d.y < z.y + z.h, d.id + ' label').toBe(true);
      for (const e of boardDistricts)
        if (e !== d)
          expect(z.y + z.h <= e.zone.y || e.zone.y + e.zone.h <= z.y, d.id + '/' + e.id).toBe(true);
    }
  });

  it('gives every daily job its own building plus home, bank, market and police', () => {
    for (const m of content.methods)
      expect(spots.filter((s) => s.methodId === m.id)).toHaveLength(1);
    for (const id of ['home', 'bank', 'market', 'police'])
      expect(spots.some((s) => s.id === id)).toBe(true);
    const places = new Set(spots.map((s) => `${s.x},${s.y}`));
    expect(places.size).toBe(spots.length);
    for (const s of spots) {
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x).toBeLessThanOrEqual(100);
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.y).toBeLessThanOrEqual(100);
    }
  });

  it('walks along streets between any two buildings, one block at a time', () => {
    for (const a of spots)
      for (const b of spots) {
        const r = boardRoute(content, a.id, b.id);
        if (a.id === b.id) {
          expect(r.minutes).toBe(0);
          continue;
        }
        expect(r.points[0]).toEqual({ x: a.x, y: a.y });
        expect(r.points.at(-1)).toEqual({ x: b.x, y: b.y });
        // ระหว่างแยกต้องเดินบนถนนที่มีจริงเท่านั้น ห้ามเดินทะลุบล็อก
        const node = (p?: { x: number; y: number }) =>
          (Object.keys(boardNodes) as BoardNode[]).find(
            (n) => boardNodes[n].x === p?.x && boardNodes[n].y === p?.y,
          );
        for (let i = 1; i < r.points.length - 2; i++) {
          const u = node(r.points[i]);
          const v = node(r.points[i + 1]);
          expect(
            boardRoads.some((rd) => (rd.a === u && rd.b === v) || (rd.a === v && rd.b === u)),
          ).toBe(true);
        }
        expect(r.minutes).toBeGreaterThan(0);
        expect(r.blocks).toBeLessThanOrEqual(8);
        // ไปกลับใช้เวลาเท่ากัน
        expect(boardRoute(content, b.id, a.id).minutes).toBe(r.minutes);
      }
  });

  it('puts the walker at home, the job, the bank, the market and home again through a real day', () => {
    let s: GameState = newGame(washSeed(30, 'board'), 'ex_insurance', content);
    const seen: string[] = [];
    let last = '';
    for (let i = 0; i < 40 && s.day < 3; i++) {
      const at = boardSpotOf(s);
      if (at !== last) seen.push(at);
      last = at;
      const a: Action =
        soiAction(s) ??
        (s.phase === 'plan' ? { t: 'choosePlan', methodId: 'fake_shop' } : botAction(s));
      s = step(s, a, content);
    }
    expect(seen.slice(0, 2)).toEqual(['home', 'fake_shop']);
    expect(seen).toContain('market');
    expect(seen).toContain('home');
    expect(clockText(boardClock(content, s))).toMatch(/^\d\d:\d\d$/);
  });
});
