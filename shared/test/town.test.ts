import { describe, expect, it } from 'vitest';
import { content } from '../data';
import {
  DAY_START,
  ROUGH_START,
  newGame,
  placeOfJob,
  replay,
  step,
  townJobMinutes,
  townNodes,
  townPlaces,
  townRoads,
  townRoute,
  townRules,
  townSeed,
  washSeed,
  type Action,
  type GameState,
} from '../src';
import { autoPlayTown, botAction, townBot } from './helpers';

const seed = (n = 'a') => townSeed(30, `town-test-${n}`);
const play = (s: GameState, ...actions: Action[]) =>
  actions.reduce((x, a) => step(x, a, content), s);
/** เล่นต่อด้วยบอทจนกลับมาเดินในเมือง */
function untilTown(s: GameState): GameState {
  for (let i = 0; i < 50 && s.phase !== 'plan' && s.phase !== 'ended'; i++)
    s = step(s, botAction(s), content);
  return s;
}

describe('Khlong Saeng town (town1)', () => {
  it('only new town seeds walk around town', () => {
    expect(townRules(seed())).toBe(true);
    expect(townRules(washSeed(30, 'x'))).toBe(false);
    const s = newGame(seed(), 'ex_insurance', content);
    expect(s.town).toMatchObject({ at: 'home', clock: DAY_START });
    expect(newGame(washSeed(30, 'x'), 'ex_insurance', content).town).toBeUndefined();
  });

  it('every job has a building, every place sits on a road', () => {
    for (const m of content.methods) expect(placeOfJob(m.id), m.id).toBeTruthy();
    const roadNodes = new Set(townRoads.flatMap(([a, b]) => [a, b]));
    for (const p of townPlaces) {
      expect(roadNodes.has(p.door), p.id).toBe(true);
      expect(p.x > 0 && p.x < 100 && p.y > 0 && p.y < 100).toBe(true);
    }
    for (const [a, b] of townRoads) expect(townNodes[a] && townNodes[b]).toBeTruthy();
  });

  it('walking costs time along real roads, the BTS is quick but costs a fare', () => {
    const s = newGame(seed(), 'ex_insurance', content);
    const r = townRoute(s, 'market');
    expect(r?.minutes).toBeGreaterThan(30);
    for (let i = 1; i < (r?.nodes.length ?? 0); i++) {
      const [a, b] = [r?.nodes[i - 1], r?.nodes[i]];
      expect(townRoads.some(([x, y]) => (x === a && y === b) || (x === b && y === a))).toBe(true);
    }
    const walked = play(s, { t: 'go', place: 'market' });
    expect(walked.town?.at).toBe('market');
    expect(walked.town?.clock).toBe(DAY_START + (r?.minutes ?? 0));
    const atStation = play(s, { t: 'go', place: 'bts' });
    const money = atStation.dirtyCash + atStation.cleanCash;
    const rode = play(atStation, { t: 'go', place: 'server' });
    expect(rode.town?.clock).toBe((atStation.town?.clock ?? 0) + 20);
    expect(rode.dirtyCash + rode.cleanCash).toBe(money - 40);
  });

  it('you must walk to the job, it takes hours, one job a day, then back to town', () => {
    let s = newGame(seed(), 'ex_insurance', content);
    expect(() => play(s, { t: 'choosePlan', methodId: 'mystery_stall' })).toThrow();
    s = play(s, { t: 'go', place: 'market' });
    const before = s.town?.clock ?? 0;
    s = play(s, { t: 'choosePlan', methodId: 'mystery_stall' });
    expect(s.town?.clock).toBe(before + townJobMinutes(s, content, 'mystery_stall'));
    s = untilTown(play(s, { t: 'confirmInvest' }));
    expect(s.phase).toBe('plan');
    expect(() => play(s, { t: 'choosePlan', methodId: 'soi_football' })).toThrow();
    // ฟอกเงินที่ร้านทองแล้วกลับมาเดินต่อ
    if (s.dirtyCash > 0) {
      s = play(s, { t: 'townAct', act: 'wash' });
      expect(s.phase).toBe('launder');
      s = play(s, { t: 'launder', cardId: s.launderOffer[0] ?? null });
      expect(s.phase).toBe('plan');
    }
    s = play(s, { t: 'townAct', act: 'shop' });
    expect(s.phase).toBe('shop');
    expect(() => play(s, { t: 'endDay' })).toThrow();
    s = play(s, { t: 'leaveShop' });
    expect(s.phase).toBe('plan');
  });

  it('sleeping at home starts tomorrow at 08:00, sleeping rough at 10:00 with Heat', () => {
    const s = newGame(seed(), 'ex_insurance', content);
    const home = play(s, { t: 'sleep' });
    expect(home.day).toBe(2);
    expect(home.town).toMatchObject({ at: 'home', clock: DAY_START, used: [] });
    const out = play(s, { t: 'go', place: 'park' }, { t: 'sleep' });
    expect(out.day).toBe(2);
    expect(out.town?.clock).toBe(ROUGH_START);
  });

  it('landmarks do what they say', () => {
    let s = newGame(seed('b'), 'ex_insurance', content);
    s = { ...s, dirtyCash: 50_000, heat: 30 };
    s = play(s, { t: 'go', place: 'server' }, { t: 'townAct', act: 'rent' });
    expect(s.town?.serverUntil).toBe(7);
    s = play(s, { t: 'go', place: 'park' }, { t: 'townAct', act: 'stroll' });
    expect(s.heat).toBe(27);
    expect(() => play(s, { t: 'townAct', act: 'stroll' })).toThrow();
    const cash = s.dirtyCash;
    s = play(s, { t: 'sleep' });
    // เว็บพนันได้เงินตอนกลางคืน (เว้นแต่โดนบุกค้น)
    expect(s.dirtyCash !== cash || s.lastResults.some((r) => r.textKey === 'serverRaid')).toBe(
      true,
    );
  });

  it('bots finish whole town runs and the server replay matches', () => {
    for (const [i, ch] of ['ex_insurance', 'share_auntie', 'orange_cat'].entries()) {
      const { state, actions } = autoPlayTown(seed(`run${i}`), ch);
      expect(state.phase).toBe('ended');
      expect(actions.some((a) => a.t === 'go')).toBe(true);
      expect(state.history.filter((h) => h.methodId).length).toBeGreaterThan(5);
      const again = replay(seed(`run${i}`), ch, actions, content);
      expect(again.end).toEqual(state.end);
    }
  });

  it('town bot never asks for an invalid move', () => {
    let s = newGame(seed('c'), 'ex_insurance', content);
    for (let i = 0; i < 400 && s.phase !== 'ended'; i++) s = step(s, townBot(s), content);
    expect(s.day).toBeGreaterThan(3);
  });
});

describe('town trip log for the next morning paper', () => {
  it('records the route, and why dirty money was not laundered', () => {
    let s = newGame(seed('trip'), 'ex_insurance', content);
    s = untilTown(play(s, { t: 'choosePlan', methodId: 'fake_shop' }, { t: 'confirmInvest' }));
    s = { ...s, dirtyCash: Math.max(s.dirtyCash, 2_000) };
    const skipped = play(s, { t: 'go', place: 'park' }, { t: 'go', place: 'home' }, { t: 'sleep' });
    const trip = skipped.history.find((h) => h.day === 1)?.trip;
    expect(trip?.path).toEqual(['home', 'park', 'home']);
    expect(trip?.walked).toBeGreaterThan(0);
    expect(trip?.missedWash?.reason).toBe('skipped');
    // ไปถึงตลาดหลังร้านทองปิด
    const late = {
      ...s,
      town: { ...(s.town as NonNullable<GameState['town']>), clock: 19 * 60 + 50 },
    };
    const missed = play(late, { t: 'go', place: 'market' }, { t: 'sleep' });
    const t2 = missed.history.find((h) => h.day === 1)?.trip;
    expect(t2?.marketAt).toBeGreaterThanOrEqual(20 * 60);
    expect(t2?.missedWash?.reason).toBe('late');
    expect(t2?.sleptAt).toBe('market');
    expect(missed.town?.today?.path).toEqual(['home']);
  });
});
