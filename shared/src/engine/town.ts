// เมืองคลองแสง (กติกา town1): วันละ 08:00–24:00 เดินไปมาในเมือง ทุกการเดินและทุกกิจกรรมกินเวลา
// งานต้มตุ๋นหลักยังวันละ 1 งาน แต่ต้องเดินไปทำที่ตึกของงานนั้น ฟอกเงินและตลาดมืดย้ายไปอยู่ที่ตลาดริมคลอง
// นอนที่บ้านคือจบวัน ผังเมือง (พิกัด ถนน โซน) ตรงกับภาพเมืองของ GPT (art/khlong-saeng-comic-zones.html)
import type { GameContent } from '../types/content';
import type { GameState, TownActId, TownDay, TownPlaceId } from '../types/state';
import { campaignDays } from './campaign';
import { clampHeat, HEAT_MAX } from './effects';
import { invariant } from './errors';
import { carOf } from './loadout';
import { getMethod } from './lookup';
import type { Rng } from './rng';
import { methodLevel } from './risk';
import { addEvidence } from './soi';

/** seed รุ่น 2.0: เมืองคลองแสง (ต่อจาก 1.3) */
export const townMarker = 'v1:risk1:back1:wash1:town1:';
export function townRules(seed: string): boolean {
  const days = campaignDays(seed);
  return days !== undefined && seed.includes(`campaign1:${days}:${townMarker}`);
}

export const TOWN_ASPECT = '1672 / 941';
/** นาทีของวัน: 08:00 = 480 ถึง 24:00 = 1440 */
export const DAY_START = 8 * 60;
export const ROUGH_START = 10 * 60;
export const DAY_END = 24 * 60;

export type TownNodeId =
  | 'northwest'
  | 'curveWest'
  | 'parkGate'
  | 'policeGate'
  | 'westCross'
  | 'westQuay'
  | 'schoolGate'
  | 'officeGate'
  | 'southCross'
  | 'centerCross'
  | 'stationGate'
  | 'civicGate'
  | 'northeast'
  | 'northCross'
  | 'eastBend'
  | 'eastCross';

/** จุดแยกบนถนน (% ของภาพเมือง) */
export const townNodes: Record<TownNodeId, { x: number; y: number }> = {
  northwest: { x: 17, y: 30 },
  curveWest: { x: 5, y: 38 },
  parkGate: { x: 7, y: 53 },
  policeGate: { x: 22, y: 83 },
  westCross: { x: 35, y: 65 },
  westQuay: { x: 31, y: 82 },
  schoolGate: { x: 58, y: 82 },
  officeGate: { x: 70, y: 74 },
  southCross: { x: 73, y: 78 },
  centerCross: { x: 57, y: 54 },
  stationGate: { x: 48, y: 34 },
  civicGate: { x: 65, y: 56 },
  northeast: { x: 75, y: 29 },
  northCross: { x: 59, y: 22 },
  eastBend: { x: 85, y: 39 },
  eastCross: { x: 82, y: 48 },
};

/** นาทีเดินต่อช่วงถนน (คูณจากเส้นทางในภาพเมือง ×3) */
export const MINUTES_PER_UNIT = 3;
export const townRoads: readonly [TownNodeId, TownNodeId, number][] = [
  ['northwest', 'curveWest', 5],
  ['curveWest', 'parkGate', 5],
  ['parkGate', 'westCross', 8],
  ['policeGate', 'westQuay', 3],
  ['westQuay', 'westCross', 6],
  ['westQuay', 'schoolGate', 8],
  ['schoolGate', 'southCross', 4],
  ['southCross', 'officeGate', 3],
  ['officeGate', 'civicGate', 6],
  ['westCross', 'centerCross', 7],
  ['centerCross', 'civicGate', 4],
  ['centerCross', 'stationGate', 7],
  ['stationGate', 'northCross', 5],
  ['northCross', 'northeast', 5],
  ['northeast', 'eastBend', 5],
  ['eastBend', 'eastCross', 3],
  ['eastCross', 'civicGate', 7],
];

/** โซนของเมือง (รูปหลายเหลี่ยม % ของภาพ) */
export const townZones: readonly {
  id: string;
  label: string;
  color: string;
  points: [number, number][];
}[] = [
  {
    id: 'home',
    label: 'ชุมชน',
    color: '#fdb06e',
    points: [
      [1, 3],
      [32, 1],
      [32, 16],
      [25, 23],
      [15, 28],
      [3, 35],
      [1, 29],
    ],
  },
  {
    id: 'park',
    label: 'สวนสาธารณะ',
    color: '#9bdb79',
    points: [
      [7, 39],
      [15, 32],
      [33, 27],
      [44, 33],
      [48, 40],
      [53, 54],
      [43, 61],
      [34, 64],
      [16, 55],
      [7, 49],
    ],
  },
  {
    id: 'rail',
    label: 'รถไฟฟ้า',
    color: '#fbe075',
    points: [
      [34, 5],
      [57, 2],
      [73, 1],
      [63, 10],
      [55, 16],
      [54, 23],
      [49, 31],
      [42, 30],
      [33, 24],
    ],
  },
  {
    id: 'civic',
    label: 'ราชการและความมั่นคง',
    color: '#c5aff5',
    points: [
      [66, 6],
      [96, 2],
      [98, 14],
      [93, 28],
      [88, 32],
      [85, 42],
      [83, 47],
      [68, 53],
      [59, 56],
      [55, 51],
      [53, 36],
      [58, 30],
      [62, 27],
      [57, 22],
    ],
  },
  {
    id: 'market',
    label: 'ตลาดและสถาบัน',
    color: '#ff9aa2',
    points: [
      [4, 57],
      [17, 57],
      [32, 66],
      [31, 76],
      [35, 78],
      [38, 68],
      [51, 60],
      [61, 59],
      [67, 66],
      [68, 76],
      [67, 85],
      [59, 92],
      [45, 93],
      [37, 98],
      [10, 98],
      [5, 91],
      [7, 83],
      [4, 72],
    ],
  },
  {
    id: 'office',
    label: 'อาคารธุรกิจ',
    color: '#79dcf3',
    points: [
      [73, 53],
      [87, 46],
      [91, 53],
      [90, 64],
      [87, 72],
      [80, 77],
      [73, 72],
      [68, 62],
    ],
  },
];

export interface TownPlace {
  id: TownPlaceId;
  label: string;
  zone: string;
  x: number;
  y: number;
  door: TownNodeId;
  /** เวลาเปิด–ปิด (นาทีของวัน) */
  open: [number, number];
  /** งานต้มตุ๋นที่ทำได้ที่นี่ */
  jobs: readonly string[];
  blurb: string;
}

const h = (hh: number, mm = 0) => hh * 60 + mm;

export const townPlaces: readonly TownPlace[] = [
  {
    id: 'home',
    label: 'บ้านเช่า',
    zone: 'home',
    x: 17,
    y: 18,
    door: 'northwest',
    open: [0, DAY_END],
    jobs: ['fake_shop', 'romance', 'cat_dub'],
    blurb: 'โน้ตบุ๊กเครื่องเก่ากับเน็ตบ้านข้างห้อง งานออนไลน์ทำจากที่นี่ นอนที่นี่คือจบวัน',
  },
  {
    id: 'park',
    label: 'สวนสาธารณะ',
    zone: 'park',
    x: 29,
    y: 47,
    door: 'parkGate',
    open: [h(6), h(22)],
    jobs: ['merit', 'foundation'],
    blurb: 'ลานกิจกรรมกับคนเดินเล่น ตั้งโต๊ะรับบริจาคได้ เดินเล่นแล้วใจเย็นลง',
  },
  {
    id: 'army',
    label: 'ค่ายทหาร',
    zone: 'civic',
    x: 80,
    y: 17,
    door: 'northeast',
    open: [h(8), h(17)],
    jobs: [],
    blurb: 'เส้นสายในค่ายช่วยเคลียร์เรื่องใหญ่ได้ แต่แพงมากและนัดได้สัปดาห์ละครั้ง',
  },
  {
    id: 'police',
    label: 'สถานีตำรวจ',
    zone: 'market',
    x: 15,
    y: 68,
    door: 'policeGate',
    open: [0, DAY_END],
    jobs: [],
    blurb: 'แจ้งเบาะแสแก๊งอื่นให้ตำรวจหันไปมองทางนั้น เปิดตลอด 24 ชั่วโมง',
  },
  {
    id: 'bts',
    label: 'BTS คลองแสง',
    zone: 'rail',
    x: 42,
    y: 15,
    door: 'stationGate',
    open: [h(6), DAY_END],
    jobs: ['ponzi'],
    blurb: 'ลานหน้าสถานีคนเยอะ เหมาะเปิดสัมมนา ขึ้นรถไฟฟ้าไปลงใกล้ทุกที่ใน 20 นาที',
  },
  {
    id: 'civic',
    label: 'ศาลาว่าการ',
    zone: 'civic',
    x: 68,
    y: 37,
    door: 'civicGate',
    open: [h(8, 30), h(16, 30)],
    jobs: [],
    blurb: 'ช่องซื่อตรงออกใบอนุญาตจริง ห้องหลังรับซอง และโต๊ะรับสมัครเลือกตั้ง',
  },
  {
    id: 'market',
    label: 'ตลาดริมคลอง',
    zone: 'market',
    x: 29,
    y: 86,
    door: 'westQuay',
    open: [h(6), DAY_END],
    jobs: ['mystery_stall', 'soi_football'],
    blurb: 'ร้านทองรับฟอกเงินหลังเลิกงาน ตลาดมืดขายของทั้งวัน มีแผงกับโต๊ะบอลให้เปิด',
  },
  {
    id: 'school',
    label: 'โรงเรียนอาชญากร',
    zone: 'market',
    x: 54,
    y: 68,
    door: 'schoolGate',
    open: [h(9), h(21)],
    jobs: [],
    blurb: 'คอร์สมุกต้มตุ๋นรุ่นพี่สอนเอง ได้ฝีมือติดตัว แต่ในห้องอาจมีสาย',
  },
  {
    id: 'server',
    label: 'อาคารเช่าเซิร์ฟเวอร์',
    zone: 'office',
    x: 80,
    y: 59,
    door: 'officeGate',
    open: [0, DAY_END],
    jobs: ['call_center', 'gambling'],
    blurb: 'ห้องเช่าเปิดคอลเซ็นเตอร์ และเช่าแร็กตั้งเว็บพนันที่ได้เงินทุกคืน',
  },
];

export const placeOf = (id: TownPlaceId): TownPlace => {
  const p = townPlaces.find((x) => x.id === id);
  invariant(p, `unknown place ${id}`);
  return p;
};

export function placeOfJob(methodId: string): TownPlace | undefined {
  return townPlaces.find((p) => p.jobs.includes(methodId));
}

/** กิจกรรมของแต่ละที่ (ไม่รวมงานต้มตุ๋น) */
export interface TownAct {
  id: TownActId;
  place: TownPlaceId;
  label: string;
  minutes: number;
  /** ข้อความผลที่ได้ */
  effect: string;
  /** เวลาเปิดของกิจกรรมนี้ (ไม่มี = ตามสถานที่) */
  open?: [number, number];
}

export const townActs: readonly TownAct[] = [
  { id: 'nap', place: 'home', label: 'งีบพักที่บ้าน', minutes: 120, effect: 'Heat −3 (วันละครั้ง)' },
  { id: 'stroll', place: 'park', label: 'เดินเล่นรอบบึง', minutes: 60, effect: 'Heat −3 (วันละครั้ง)' },
  {
    id: 'tipoff',
    place: 'police',
    label: 'แจ้งเบาะแสแก๊งอื่น',
    minutes: 90,
    effect: 'Heat −4 กรรมดี +1 (วันละครั้ง)',
  },
  {
    id: 'permit',
    place: 'civic',
    label: 'ขอใบอนุญาตช่องซื่อตรง',
    minutes: 60,
    effect: 'งานวันนี้ Heat −25% ถ้า Heat ยังไม่ถึง 50',
  },
  {
    id: 'bribe',
    place: 'civic',
    label: 'ยัดซองห้องหลัง',
    minutes: 45,
    effect: 'Heat −10 แต่ติดสายข้าราชการเลว',
  },
  {
    id: 'campaign',
    place: 'civic',
    label: 'ลงสมัครเลือกตั้ง',
    minutes: 240,
    effect: 'ได้ที่นั่ง = งบโครงการทุกคืน แต่มีข่าวฉาว',
  },
  {
    id: 'connection',
    place: 'army',
    label: 'ฝากเรื่องเส้นสายในค่าย',
    minutes: 60,
    effect: 'Heat −20 (สัปดาห์ละครั้ง)',
  },
  {
    id: 'study',
    place: 'school',
    label: 'เรียนคอร์สมุกต้มตุ๋น',
    minutes: 180,
    effect: 'ฝีมือ +1: รายได้ทุกงาน +5%',
  },
  {
    id: 'rent',
    place: 'server',
    label: 'เช่าแร็กตั้งเว็บพนัน 7 วัน',
    minutes: 30,
    effect: 'ได้เงินสกปรกทุกคืน แต่โดนบุกค้นได้',
  },
  {
    id: 'wash',
    place: 'market',
    label: 'ฟอกเงินที่ร้านทอง',
    minutes: 60,
    effect: 'เลือกการ์ดฟอกเงินของวันนี้',
    open: [h(10), h(20)],
  },
  {
    id: 'shop',
    place: 'market',
    label: 'เดินตลาดมืด',
    minutes: 30,
    effect: 'ซื้อของ อัปเกรด และดีลเถื่อน',
  },
];

export const actOf = (id: TownActId): TownAct => {
  const a = townActs.find((x) => x.id === id);
  invariant(a, `unknown act ${id}`);
  return a;
};

// ---------- ตัวเลขของกติกา ----------
export const town = {
  btsMinutes: 20,
  btsFare: 40,
  patrolHeat: 50,
  patrolGain: 3,
  roughHeat: 3,
  napHeat: 3,
  strollHeat: 3,
  tipoffHeat: 4,
  permitPct: 25,
  permitMaxHeat: 50,
  permitCost: 1_000,
  permitDeniedHeat: 4,
  bribeBase: 800,
  bribePerHeat: 30,
  bribeHeat: 10,
  tiePct: 4,
  tieHeat: 15,
  campaignCost: 15_000,
  campaignFame: 25,
  seatPay: 1_200,
  seatHeat: 2,
  scandalPct: 3,
  scandalHeat: 25,
  connectionCost: 6_000,
  connectionHeat: 20,
  connectionEvery: 7,
  studyCost: 1_500,
  studyPct: 5,
  maxSkill: 3,
  informantPct: 15,
  informantHeat: 8,
  rentCost: 4_000,
  rentDays: 7,
  serverBase: 500,
  serverPerDay: 150,
  serverRaidFrom: 30,
  raidHeat: 12,
} as const;

/** ชั่วโมงทำงานต้มตุ๋น 1 กะ */
export function townJobMinutes(s: GameState, c: GameContent, methodId: string): number {
  return (3 + methodLevel(s, c, getMethod(c, methodId))) * 60;
}

const carPct: Record<string, number> = { none: 100, scooter: 80, pickup: 70, sports: 55 };

export interface TownRoute {
  nodes: TownNodeId[];
  points: { x: number; y: number }[];
  minutes: number;
  /** ผ่านด่านตำรวจ */
  patrol: boolean;
  bts: boolean;
  fare: number;
}

/** ด่านตำรวจวันนี้: เปลี่ยนทุกวันตามวันที่ (ไม่ใช้ RNG) */
const patrolSets: readonly TownNodeId[][] = [
  ['westCross', 'northCross'],
  ['centerCross', 'eastBend'],
  ['parkGate', 'southCross'],
  ['stationGate', 'westQuay'],
];
export function patrolNodes(day: number): readonly TownNodeId[] {
  return patrolSets[(day - 1) % patrolSets.length] ?? [];
}

function shortest(
  from: TownNodeId,
  to: TownNodeId,
  avoid: readonly TownNodeId[],
): { nodes: TownNodeId[]; units: number } | null {
  const dist = new Map<TownNodeId, number>([[from, 0]]);
  const prev = new Map<TownNodeId, TownNodeId>();
  const done = new Set<TownNodeId>();
  while (true) {
    let at: TownNodeId | null = null;
    for (const [n, d] of dist)
      if (!done.has(n) && (at === null || d < (dist.get(at) ?? Infinity))) at = n;
    if (at === null) return null;
    if (at === to) break;
    done.add(at);
    for (const [a, b, w] of townRoads) {
      const next = a === at ? b : b === at ? a : null;
      if (!next || done.has(next) || (avoid.includes(next) && next !== to)) continue;
      const d = (dist.get(at) ?? 0) + w;
      if (d < (dist.get(next) ?? Infinity)) {
        dist.set(next, d);
        prev.set(next, at);
      }
    }
  }
  const nodes: TownNodeId[] = [to];
  while (nodes[0] !== from) {
    const p = prev.get(nodes[0] as TownNodeId);
    if (!p) break;
    nodes.unshift(p);
  }
  return { nodes, units: dist.get(to) ?? 0 };
}

/** เส้นทางจากที่อยู่ตอนนี้ไปอีกที่ (detour = อ้อมด่านตำรวจ) */
export function townRoute(s: GameState, to: TownPlaceId, detour = false): TownRoute | null {
  const t = s.town;
  invariant(t, 'not a town run');
  const a = placeOf(t.at);
  const b = placeOf(to);
  const patrol = patrolNodes(s.day);
  if (t.at === 'bts' && to !== 'bts' && !detour) {
    // รถไฟฟ้า + วินมอเตอร์ไซค์ ลงใกล้ทุกที่
    return {
      nodes: [a.door, b.door],
      points: [
        { x: a.x, y: a.y },
        { x: b.x, y: b.y },
      ],
      minutes: town.btsMinutes,
      patrol: false,
      bts: true,
      fare: town.btsFare,
    };
  }
  const r = shortest(a.door, b.door, detour ? patrol : []);
  if (!r) return null;
  const pct = carPct[carOf(s).id] ?? 100;
  return {
    nodes: r.nodes,
    points: [{ x: a.x, y: a.y }, ...r.nodes.map((n) => townNodes[n]), { x: b.x, y: b.y }],
    minutes: Math.max(5, Math.round((r.units * MINUTES_PER_UNIT * pct) / 100 / 5) * 5),
    patrol: r.nodes.some((n) => patrol.includes(n)),
    bts: false,
    fare: 0,
  };
}

const money = (s: GameState) => s.dirtyCash + s.cleanCash;
function pay(s: GameState, amount: number): void {
  invariant(money(s) >= amount, `not enough money for ${amount}`);
  const fromDirty = Math.min(s.dirtyCash, amount);
  s.dirtyCash -= fromDirty;
  s.cleanCash -= amount - fromDirty;
}

function isOpen(window: [number, number], at: number): boolean {
  return at >= window[0] && at < window[1];
}

const freshDay = (at: TownPlaceId): TownDay => ({
  path: [at],
  walked: 0,
  detours: 0,
  detourExtra: 0,
  bts: 0,
  notes: [],
});
const dayOf = (t: NonNullable<GameState['town']>): TownDay => (t.today ??= freshDay(t.at));

export function newTown(): NonNullable<GameState['town']> {
  return { at: 'home', clock: DAY_START, used: [], skill: 0, ties: 0 };
}

/** เดินไปที่อื่น */
export function townGo(s: GameState, to: TownPlaceId, detour = false): void {
  const t = s.town;
  invariant(t, 'not a town run');
  invariant(to !== t.at, 'already here');
  const r = townRoute(s, to, detour);
  invariant(r, 'no way around the checkpoint');
  invariant(t.clock + r.minutes <= DAY_END, 'too late to walk there');
  if (r.fare) pay(s, r.fare);
  const d = dayOf(t);
  d.walked += r.minutes;
  d.path.push(to);
  if (r.bts) d.bts++;
  if (detour) {
    d.detours++;
    const fast = townRoute(s, to);
    d.detourExtra += Math.max(0, r.minutes - (fast?.minutes ?? r.minutes));
  }
  t.clock += r.minutes;
  t.at = to;
  if (to === 'market') d.marketAt = t.clock;
  // ด่านตำรวจจำหน้าได้วันละครั้ง
  if (r.patrol && s.heat >= town.patrolHeat && !t.spotted) {
    t.spotted = true;
    s.heat += town.patrolGain;
    clampHeat(s);
    s.lastResults.push({ kind: 'town', textKey: 'patrol', heat: town.patrolGain });
  }
}

/** ราคาของกิจกรรมตอนนี้ (0 = ฟรี) */
export function actCost(s: GameState, id: TownActId): number {
  switch (id) {
    case 'permit':
      return town.permitCost;
    case 'bribe':
      return town.bribeBase + town.bribePerHeat * s.heat;
    case 'campaign':
      return town.campaignCost;
    case 'connection':
      return town.connectionCost;
    case 'study':
      return town.studyCost * ((s.town?.skill ?? 0) + 1);
    case 'rent':
      return town.rentCost;
    default:
      return 0;
  }
}

/** ทำกิจกรรมนี้ตอนนี้ไม่ได้เพราะอะไร (null = ทำได้) */
export function actBlock(s: GameState, id: TownActId): string | null {
  const t = s.town;
  if (!t) return 'not a town run';
  const a = actOf(id);
  if (t.at !== a.place) return `ต้องไปที่${placeOf(a.place).label}`;
  if (!isOpen(a.open ?? placeOf(a.place).open, t.clock)) return 'ปิดอยู่';
  if (t.clock + a.minutes > DAY_END) return 'เวลาไม่พอ';
  if (money(s) < actCost(s, id)) return 'เงินไม่พอ';
  const today = s.history.at(-1)?.day === s.day ? s.history.at(-1) : undefined;
  switch (id) {
    case 'nap':
    case 'stroll':
    case 'tipoff':
    case 'bribe':
      return t.used.includes(id) ? 'วันนี้ทำแล้ว' : null;
    case 'permit':
      if (today?.methodId) return 'ต้องขอก่อนเริ่มงาน';
      return t.permit ? 'ได้ใบอนุญาตวันนี้แล้ว' : null;
    case 'campaign':
      if (t.seat) return 'เป็นนักการเมืองอยู่แล้ว';
      if (t.used.includes('campaign')) return 'สมัครได้วันละครั้ง';
      return s.fame < town.campaignFame ? `ต้องมีชื่อเสียง ${town.campaignFame}` : null;
    case 'connection':
      return t.connectionDay !== undefined && s.day < t.connectionDay + town.connectionEvery
        ? 'ยังไม่ครบสัปดาห์'
        : null;
    case 'study':
      return t.skill >= town.maxSkill ? 'เรียนครบแล้ว' : null;
    case 'rent':
      return t.serverUntil !== undefined && t.serverUntil >= s.day ? 'เช่าอยู่แล้ว' : null;
    case 'wash':
      if (!today?.methodId) return 'ร้านทองรับเฉพาะเงินหลังเลิกงาน';
      if (t.used.includes('wash')) return 'วันนี้ฟอกแล้ว';
      return s.dirtyCash > 0 ? null : 'ไม่มีเงินสกปรก';
    case 'shop':
      return null;
  }
}

/** ทำกิจกรรม: คืน 'wash' / 'shop' ถ้าต้องเปิดหน้าฟอกเงิน/ตลาดมืด */
export function townAct(s: GameState, id: TownActId, rng: Rng): 'wash' | 'shop' | null {
  const t = s.town;
  invariant(t, 'not a town run');
  const block = actBlock(s, id);
  invariant(block === null, `act ${id} unavailable: ${block}`);
  const a = actOf(id);
  pay(s, actCost(s, id));
  t.clock += a.minutes;
  if (!t.used.includes(id)) t.used.push(id);
  const result = (textKey: string, heat = 0, success = true) =>
    dayOf(t).notes.push(textKey) &&
    s.lastResults.push({ kind: 'town', textKey, ...(heat ? { heat } : {}), success });
  const cool = (n: number) => {
    const before = s.heat;
    s.heat -= n;
    clampHeat(s);
    return s.heat - before;
  };
  switch (id) {
    case 'nap':
      result('nap', cool(town.napHeat));
      return null;
    case 'stroll':
      result('stroll', cool(town.strollHeat));
      return null;
    case 'tipoff':
      s.karma += 1;
      result('tipoff', cool(town.tipoffHeat));
      return null;
    case 'permit':
      if (s.heat >= town.permitMaxHeat) {
        s.heat += town.permitDeniedHeat;
        clampHeat(s);
        result('permitDenied', town.permitDeniedHeat, false);
      } else {
        t.permit = true;
        result('permit');
      }
      return null;
    case 'bribe':
      t.ties++;
      result('bribe', cool(town.bribeHeat));
      return null;
    case 'campaign': {
      const win = rng.chance(Math.min(85, 40 + s.fame / 2));
      if (win) {
        t.seat = true;
        s.fame += 5;
        result('elected');
      } else {
        s.fame += 3;
        result('lostElection', 0, false);
      }
      return null;
    }
    case 'connection':
      t.connectionDay = s.day;
      result('connection', cool(town.connectionHeat));
      return null;
    case 'study':
      t.skill++;
      if (rng.chance(town.informantPct)) {
        s.heat += town.informantHeat;
        clampHeat(s);
        addEvidence(s, 'witness', 1);
        result('informant', town.informantHeat, false);
      } else result('study');
      return null;
    case 'rent':
      t.serverUntil = s.day + town.rentDays - 1;
      t.serverSince = s.day;
      result('rent');
      return null;
    case 'wash':
      return 'wash';
    case 'shop':
      return 'shop';
  }
}

/** รายได้ทุกงาน +% จากฝีมือที่เรียนมา */
export function townIncomePct(s: GameState): number {
  return (s.town?.skill ?? 0) * town.studyPct;
}

/** Heat ของงานวันนี้ −% จากใบอนุญาต */
export function townHeatPct(s: GameState): number {
  return s.town?.permit ? -town.permitPct : 0;
}

/** เช็กก่อนเริ่มงานต้มตุ๋นในเมือง และหักเวลา */
export function townStartJob(s: GameState, c: GameContent, methodId: string): void {
  const t = s.town;
  invariant(t, 'not a town run');
  const p = placeOfJob(methodId);
  invariant(p, `no building for ${methodId}`);
  invariant(t.at === p.id, `walk to ${p.label} first`);
  invariant(isOpen(p.open, t.clock), `${p.label} is closed`);
  const minutes = townJobMinutes(s, c, methodId);
  invariant(t.clock + minutes <= DAY_END, 'not enough time left today');
  t.clock += minutes;
}

/** จบวัน: นอนที่บ้าน หรือนอนข้างทาง */
export function townSleep(s: GameState): void {
  const t = s.town;
  invariant(t, 'not a town run');
  t.rough = t.at !== 'home';
  if (t.rough) {
    s.heat += town.roughHeat;
    clampHeat(s);
    s.lastResults.push({ kind: 'town', textKey: 'rough', heat: town.roughHeat, success: false });
  }
  // จดการเดินทางของวันนี้ไว้ให้ข่าวพรุ่งนี้เล่า
  const log = s.history.at(-1);
  if (log?.day !== s.day) return;
  const d = dayOf(t);
  const closes = actOf('wash').open?.[1] ?? DAY_END;
  let missedWash: NonNullable<GameState['history'][number]['trip']>['missedWash'];
  if (log.methodId && !t.used.includes('wash') && s.dirtyCash > 0) {
    const late = d.marketAt !== undefined ? d.marketAt >= closes : t.clock >= closes;
    const detourCost = d.marketAt !== undefined && d.marketAt - d.detourExtra < closes;
    missedWash = {
      dirty: s.dirtyCash,
      reason: late ? (d.detours > 0 && detourCost ? 'detour' : 'late') : 'skipped',
    };
  }
  log.trip = {
    ...d,
    path: [...d.path],
    notes: [...d.notes],
    end: t.clock,
    sleptAt: t.at,
    spotted: t.spotted === true,
    ...(missedWash && { missedWash }),
    night: [],
  };
}

/** ตอนข้ามคืน: เว็บพนัน งบโครงการ เส้นสาย แล้วเริ่มวันใหม่ */
export function townNight(s: GameState, rng: Rng): void {
  const t = s.town;
  if (!t) return;
  const before = s.lastResults.length;
  const night = s.day;
  if (t.serverUntil !== undefined && t.serverUntil >= night) {
    const raidPct = Math.max(0, s.heat - town.serverRaidFrom) / 3;
    if (rng.chance(raidPct)) {
      delete t.serverUntil;
      delete t.serverSince;
      s.heat += town.raidHeat;
      addEvidence(s, 'contraband', 2, 'gambling');
      s.lastResults.push({
        kind: 'town',
        textKey: 'serverRaid',
        heat: town.raidHeat,
        success: false,
      });
    } else {
      const days = night - (t.serverSince ?? night);
      const income = town.serverBase + town.serverPerDay * days;
      s.dirtyCash += income;
      s.flowNote = { ...s.flowNote, job: (s.flowNote?.job ?? 0) + income };
      s.lastResults.push({ kind: 'town', textKey: 'server', dirtyCash: income });
    }
  }
  if (t.seat) {
    if (rng.chance(town.scandalPct)) {
      t.seat = false;
      s.heat += town.scandalHeat;
      addEvidence(s, 'paper', 2);
      s.lastResults.push({
        kind: 'town',
        textKey: 'scandal',
        heat: town.scandalHeat,
        success: false,
      });
    } else {
      s.dirtyCash += town.seatPay;
      s.heat += town.seatHeat;
      s.flowNote = { ...s.flowNote, job: (s.flowNote?.job ?? 0) + town.seatPay };
      s.lastResults.push({ kind: 'town', textKey: 'seat', dirtyCash: town.seatPay });
    }
  }
  if (t.ties > 0 && rng.chance(t.ties * town.tiePct)) {
    t.ties = 0;
    s.heat += town.tieHeat;
    addEvidence(s, 'paper', 2);
    s.lastResults.push({ kind: 'town', textKey: 'ties', heat: town.tieHeat, success: false });
  }
  s.heat = Math.min(HEAT_MAX - 1, s.heat);
  clampHeat(s);
  const trip = s.history.at(-1)?.day === s.day ? s.history.at(-1)?.trip : undefined;
  if (trip)
    for (const r of s.lastResults.slice(before))
      if (r.kind === 'town' && r.textKey) trip.night.push(r.textKey);
  t.clock = t.rough ? ROUGH_START : DAY_START;
  t.at = 'home';
  t.used = [];
  delete t.permit;
  delete t.rough;
  delete t.spotted;
  t.today = freshDay('home');
}

export function clockLabel(min: number): string {
  const hh = Math.floor(min / 60) % 24;
  const mm = min % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
