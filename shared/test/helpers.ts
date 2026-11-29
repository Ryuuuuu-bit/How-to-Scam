import { content } from '../data';
import {
  actBlock,
  actCost,
  actOf,
  currentOffer,
  DAY_END,
  escapeOf,
  newGame,
  placeOfJob,
  step,
  townJobMinutes,
  townRoute,
  unlockedMethods,
} from '../src';
import type { Action, GameState, TownActId, TownPlaceId } from '../src';

/** ตอบเรื่องในซอยที่ต้องตัดสินใจก่อนเริ่มงาน (รุ่น 1.0) */
export function soiAction(s: GameState): Action | null {
  if (s.phase !== 'plan') return null;
  if (s.soi?.pendingShape)
    return { t: 'shapePlace', place: s.soi.pendingShape, form: s.day % 2 ? 'patron' : 'show' };
  if (s.soi?.appointment?.day === s.day)
    return { t: 'appointment', npc: s.soi.appointment.npcs[0] };
  return null;
}

/** บอทเล่นอัตโนมัติแบบตายตัว (ไม่มีสุ่มของตัวเอง) ใช้ทดสอบทั้งรอบ */
export function botAction(s: GameState): Action {
  const money = s.dirtyCash + s.cleanCash;
  switch (s.phase) {
    case 'plan': {
      const soi = soiAction(s);
      if (soi) return soi;
      if (s.day === s.maxDays && s.cleanCash > 0 && s.heat > 90) return { t: 'retire' };
      if (s.heat > 85) return { t: 'choosePlan', methodId: null };
      const options = unlockedMethods(s, content).filter((m) => m.cost <= money);
      if (options.length === 0) return { t: 'choosePlan', methodId: null };
      // สลับวิธีตามวัน เพื่อให้ทดสอบหลายกลไก
      const m = options[s.day % options.length];
      return { t: 'choosePlan', methodId: m?.id ?? null };
    }
    case 'invest': {
      const bought = s.dailyItems['ads'] ?? 0;
      const banned = currentOffer(s, content)?.ban?.includes('ads') ?? false;
      if (bought === 0 && money > 10_000 && s.todayMethodId && !banned)
        return { t: 'invest', itemId: 'ads' };
      return { t: 'confirmInvest' };
    }
    case 'call':
      return { t: 'callPitch', pitchId: s.call?.pitchIds[0] ?? '' };
    case 'event':
      return { t: 'eventChoice', choiceIdx: 0 };
    case 'launder':
      return { t: 'launder', cardId: s.launderOffer[0] ?? null };
    case 'shop': {
      // รอบ 1.0: ช้อปตลาดมืดกับห้องลับบ้าง ให้ทดสอบร้านใหม่ไปพร้อมกัน
      const m = s.market;
      if (m && m.day === s.day) {
        const offer = m.offers.find((id) => !m.bought.includes(id) && (s.upgrades[id] ?? 0) === 0);
        if (offer && money > 20_000) return { t: 'buy', itemId: offer };
        if ((s.upgrades.hideout ?? 0) < 3 && money > 60_000) return { t: 'buy', itemId: 'hideout' };
      }
      return { t: 'endDay' };
    }
    case 'escape': {
      const e = escapeOf(s);
      if (e.step === 'disguise') return { t: 'escapeDisguise', id: 'none' };
      if (e.step === 'route') return { t: 'escapeRoute', id: 'market' };
      if (e.step === 'event') return { t: 'escapeEvent', choiceIdx: 1 };
      if (e.step === 'bribe') return { t: 'escapeBribe', pay: false };
      return { t: 'escapeQte', hits: 3 };
    }
    case 'ended':
      throw new Error('game ended');
  }
}

export function autoPlay(seed: string, characterId = 'ex_insurance') {
  let s = newGame(seed, characterId, content);
  const actions: Action[] = [];
  for (let i = 0; i < 5_000 && s.phase !== 'ended'; i++) {
    const a = botAction(s);
    actions.push(a);
    s = step(s, a, content);
  }
  return { state: s, actions };
}

export type TownStyle = 'greedy' | 'bold' | 'careful' | 'random';

/**
 * เมืองคลองแสง (town1): แปลงการตัดสินใจของบอทแบบเดิม (ทำงานอะไรวันนี้) เป็นการเดินในเมือง
 * เดินไปตึกของงาน → ทำงาน → แวะร้านทองฟอกเงิน → ตลาดมืด → กิจกรรมตามนิสัย → กลับบ้านนอน
 */
export function townWrap(
  s: GameState,
  base: (s: GameState) => Action,
  style: TownStyle = 'bold',
): Action {
  const t = s.town;
  if (!t) return base(s);
  if (s.phase === 'shop') {
    const a = base(s);
    return a.t === 'endDay' ? { t: 'leaveShop' } : a;
  }
  if (s.phase !== 'plan') return base(s);
  const a = base(s);
  if (a.t !== 'choosePlan') return a;
  const money = s.dirtyCash + s.cleanCash;
  const done = s.history.at(-1)?.day === s.day;
  /** เดินไป p: Heat สูงแล้วอ้อมด่านตำรวจถ้าอ้อมได้ทัน */
  const walk = (p: TownPlaceId, extra = 0): Action | null => {
    const r = townRoute(s, p);
    if (!r || t.clock + r.minutes + extra > DAY_END || money < r.fare) return null;
    if (r.patrol && s.heat >= 45 && !t.spotted) {
      const d = townRoute(s, p, true);
      if (d && t.clock + d.minutes + extra <= DAY_END) return { t: 'go', place: p, detour: true };
    }
    return { t: 'go', place: p };
  };
  const goDo = (act: TownActId): Action | null => {
    const where = actOf(act).place;
    if (t.at !== where) return walk(where, actOf(act).minutes);
    return actBlock(s, act) === null ? { t: 'townAct', act } : null;
  };
  const home = (): Action => (t.at === 'home' ? { t: 'sleep' } : (walk('home') ?? { t: 'sleep' }));
  const want = (act: TownActId, ok: boolean): Action | null => {
    if (!ok || t.used.includes(act)) return null;
    // ไปถึงแล้วทำไม่ได้ (ปิด/เงินไม่พอ) ก็ข้ามไป
    if (t.at === actOf(act).place && actBlock(s, act) !== null) return null;
    return goDo(act);
  };
  if (!done) {
    if (a.methodId === null) return want('nap', s.heat > 20) ?? home();
    // ก่อนทำงาน: สายระวังขอใบอนุญาตจริง สายกล้ายัดซองเมื่อ Heat สูง
    const pre =
      want('permit', style === 'careful' && s.heat < 50 && money > 3_000 && t.clock < 15 * 60) ??
      want('bribe', style === 'bold' && s.heat >= 55 && money > 8_000);
    if (pre) return pre;
    const p = placeOfJob(a.methodId);
    if (!p) return a;
    const minutes = townJobMinutes(s, content, a.methodId);
    if (t.at === p.id) return t.clock + minutes <= DAY_END ? a : { t: 'sleep' };
    return walk(p.id, minutes) ?? home();
  }
  const after =
    want('wash', s.dirtyCash > 0) ??
    want('shop', t.at === 'market' && money > 5_000) ??
    want('rent', (style === 'greedy' || style === 'bold') && money > 15_000 && s.heat < 50) ??
    want('study', style !== 'random' && money > 6_000 + actCost(s, 'study')) ??
    want('campaign', style === 'greedy' && money > 40_000) ??
    want('connection', s.heat >= 60 && money > 20_000) ??
    want('stroll', style === 'careful' && s.heat > 25) ??
    want('tipoff', style === 'careful' && s.heat > 40);
  return after ?? home();
}

/** บอทในเทสต์แบบเดินเมือง */
export function townBot(s: GameState): Action {
  return townWrap(s, botAction);
}

export function autoPlayTown(seed: string, characterId = 'ex_insurance') {
  let s = newGame(seed, characterId, content);
  const actions: Action[] = [];
  for (let i = 0; i < 20_000 && s.phase !== 'ended'; i++) {
    const a = townBot(s);
    actions.push(a);
    s = step(s, a, content);
  }
  return { state: s, actions };
}
