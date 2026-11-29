// กระดานซอย: ผังเมืองที่สร้างจากงานรายวัน ตัวหมากเดินตามถนนระหว่างจุดต่างๆ ของวัน
// เป็นข้อมูลแสดงผลล้วน ไม่ใช้ RNG และไม่แก้ state จึงไม่กระทบเซฟ การ replay หรือคะแนน
// พิกัดเป็น % ของกระดานสัดส่วน 3:4 (กว้าง 100 สูง 100) ใช้ร่วมกับภาพพื้น board--map
//
// ผังเมือง "ซอยไทยยามค่ำ": 5 ย่าน ถนนไม่ใช่ตาราง มีถนนเลียบคลองโค้งด้านล่าง ซอยลัดเฉียง
// และถนนใหญ่ด้านบน ทางเดินหาด้วยเส้นทางที่ใช้เวลาน้อยที่สุด
import type { GameContent } from '../types/content';
import type { GameState } from '../types/state';

/** แยก/หัวมุมถนน */
export const boardNodes = {
  nw: { x: 18, y: 30 },
  n: { x: 50, y: 27 },
  ne: { x: 82, y: 31 },
  w: { x: 16, y: 52 },
  c: { x: 48, y: 50 },
  e: { x: 80, y: 47 },
  sw: { x: 22, y: 74 },
  s: { x: 50, y: 68 },
  se: { x: 78, y: 72 },
  cw: { x: 12, y: 92 },
  cm: { x: 48, y: 95 },
  ce: { x: 88, y: 91 },
} as const;
export type BoardNode = keyof typeof boardNodes;

/** ถนน: ถนนใหญ่ (avenue) ซอย (soi) ซอยลัด (alley) และถนนเลียบคลอง (canal) */
export type RoadKind = 'avenue' | 'soi' | 'alley' | 'canal';
export const boardRoads: readonly { a: BoardNode; b: BoardNode; kind: RoadKind }[] = [
  { a: 'nw', b: 'n', kind: 'avenue' },
  { a: 'n', b: 'ne', kind: 'avenue' },
  { a: 'nw', b: 'w', kind: 'soi' },
  { a: 'n', b: 'c', kind: 'soi' },
  { a: 'ne', b: 'e', kind: 'soi' },
  { a: 'w', b: 'c', kind: 'soi' },
  { a: 'c', b: 'e', kind: 'soi' },
  { a: 'w', b: 'sw', kind: 'soi' },
  { a: 'c', b: 's', kind: 'soi' },
  { a: 'e', b: 'se', kind: 'soi' },
  { a: 'sw', b: 's', kind: 'soi' },
  { a: 's', b: 'se', kind: 'soi' },
  { a: 'nw', b: 'c', kind: 'alley' },
  { a: 'c', b: 'se', kind: 'alley' },
  { a: 'sw', b: 'cw', kind: 'soi' },
  { a: 's', b: 'cm', kind: 'soi' },
  { a: 'se', b: 'ce', kind: 'soi' },
  { a: 'cw', b: 'cm', kind: 'canal' },
  { a: 'cm', b: 'ce', kind: 'canal' },
];

/** ย่านของเมือง (ป้ายบนกระดาน และให้ GPT วาดบรรยากาศแต่ละย่าน) */
export const boardDistricts = [
  { id: 'office', label: 'ย่านตึกสูง', x: 50, y: 4.5 },
  { id: 'temple', label: 'ย่านวัด', x: 10, y: 36 },
  { id: 'square', label: 'ลานกลางซอย', x: 50, y: 36 },
  { id: 'yard', label: 'ย่านโกดัง', x: 88, y: 40 },
  { id: 'canal', label: 'ตลาดริมคลอง', x: 50, y: 74 },
] as const;

export type FixedSpot = 'home' | 'bank' | 'market' | 'police';
export interface BoardSpot {
  id: string;
  /** ตำแหน่งที่วาดตึก (% ของกระดาน) */
  x: number;
  y: number;
  /** ทางเข้าตึก: แยกที่ตึกหันหน้าไปหา */
  door: BoardNode;
  /** ชื่อป้ายตึก */
  label: string;
  /** ย่านที่ตึกตั้งอยู่ */
  district: (typeof boardDistricts)[number]['id'];
  /** งานในตึกนี้ (ไม่มี = จุดประจำ) */
  methodId?: string;
}

/** ผังตึก: 10 งาน + บ้าน ธนาคาร ตลาดมืด โรงพัก จัดเป็นย่านตามประเภทงาน */
const layout: Record<string, Omit<BoardSpot, 'id' | 'methodId'>> = {
  police: { x: 10, y: 17, door: 'nw', label: 'โรงพักซอย', district: 'office' },
  call_center: { x: 34, y: 14, door: 'n', label: 'ตึกคอลเซ็นเตอร์', district: 'office' },
  ponzi: { x: 66, y: 13, door: 'n', label: 'ห้องสัมมนาเหรียญลม', district: 'office' },
  gambling: { x: 90, y: 19, door: 'ne', label: 'บ่อนออนไลน์ชั้นสอง', district: 'office' },
  merit: { x: 10, y: 46, door: 'w', label: 'ลานงานบุญ', district: 'temple' },
  foundation: { x: 30, y: 41, door: 'w', label: 'มูลนิธิช่วยตัวเอง', district: 'temple' },
  romance: { x: 66, y: 38, door: 'c', label: 'คาเฟ่หาคู่ออนไลน์', district: 'square' },
  soi_football: { x: 92, y: 59, door: 'e', label: 'สนามบอลหลังโกดัง', district: 'yard' },
  mystery_stall: { x: 64, y: 59, door: 's', label: 'แผงกล่องสุ่ม', district: 'square' },
  fake_shop: { x: 32, y: 62, door: 'sw', label: 'ห้องแพ็กของเพจ', district: 'square' },
  cat_dub: { x: 90, y: 79, door: 'se', label: 'สตูดิโอพากย์แมว', district: 'yard' },
  home: { x: 8, y: 80, door: 'sw', label: 'บ้านเช่า', district: 'canal' },
  market: { x: 34, y: 84, door: 'cm', label: 'ตลาดมืด', district: 'canal' },
  bank: { x: 66, y: 84, door: 'cm', label: 'ธนาคาร', district: 'canal' },
};
/** ที่ว่างสำรองสำหรับงานที่เพิ่มทีหลัง */
const spare: Omit<BoardSpot, 'id' | 'methodId' | 'label'>[] = [
  { x: 34, y: 30, door: 'n', district: 'square' },
  { x: 64, y: 30, door: 'n', district: 'square' },
  { x: 64, y: 74, door: 's', district: 'canal' },
];
export const fixedSpots: readonly FixedSpot[] = ['home', 'bank', 'market', 'police'];

/** ตึกทั้งหมดบนกระดาน: งานทุกงานจาก content.methods มีตึกของตัวเอง */
export function boardSpots(c: GameContent): BoardSpot[] {
  const out: BoardSpot[] = fixedSpots.flatMap((id) => {
    const at = layout[id];
    return at ? [{ id, ...at }] : [];
  });
  let free = 0;
  for (const m of c.methods) {
    const slot = spare[free % spare.length] ?? {
      x: 50,
      y: 50,
      door: 'c' as BoardNode,
      district: 'square' as const,
    };
    const at = layout[m.id] ?? { ...slot, label: m.name.th };
    if (!layout[m.id]) free++;
    out.push({ id: m.id, methodId: m.id, ...at });
  }
  return out;
}

export interface Point {
  x: number;
  y: number;
}

/** นาทีเดินต่อระยะ 1% ของกระดาน แยกตามชนิดถนน (ซอยลัดเร็วแต่แคบ ถนนเลียบคลองเดินสบาย) */
const pace: Record<RoadKind, number> = { avenue: 0.9, soi: 1.1, alley: 1, canal: 0.8 };
/** นาทีเดินจากตึกถึงแยกหน้าตึก */
export const MINUTES_TO_DOOR = 8;
/** นาทีเดินเฉลี่ยต่อช่วงถนนหนึ่งช่วง (ใช้บอกผู้เล่นคร่าวๆ) */
export const MINUTES_PER_BLOCK = 30;

const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
const roadMinutes = (a: BoardNode, b: BoardNode, kind: RoadKind) =>
  Math.round(dist(boardNodes[a], boardNodes[b]) * pace[kind]);

/** เส้นทางที่ใช้เวลาน้อยที่สุดระหว่างแยก (Dijkstra บนกราฟถนน) */
function nodePath(from: BoardNode, to: BoardNode): { nodes: BoardNode[]; minutes: number } {
  const ids = Object.keys(boardNodes) as BoardNode[];
  const best = new Map<BoardNode, number>(ids.map((n) => [n, Infinity]));
  const prev = new Map<BoardNode, BoardNode>();
  const open = new Set(ids);
  best.set(from, 0);
  while (open.size) {
    let u: BoardNode | undefined;
    for (const n of open)
      if (u === undefined || (best.get(n) ?? Infinity) < (best.get(u) ?? Infinity)) u = n;
    if (u === undefined || u === to) break;
    open.delete(u);
    for (const r of boardRoads) {
      const v = r.a === u ? r.b : r.b === u ? r.a : undefined;
      if (!v || !open.has(v)) continue;
      const alt = (best.get(u) ?? Infinity) + roadMinutes(r.a, r.b, r.kind);
      if (alt < (best.get(v) ?? Infinity)) {
        best.set(v, alt);
        prev.set(v, u);
      }
    }
  }
  const nodes: BoardNode[] = [to];
  for (let n = to; n !== from;) {
    const p = prev.get(n);
    if (!p) break;
    nodes.unshift(p);
    n = p;
  }
  return { nodes, minutes: best.get(to) ?? 0 };
}

export interface BoardRoute {
  points: Point[];
  minutes: number;
  /** จำนวนช่วงถนน (ใช้นับก้าวของแอนิเมชัน) */
  blocks: number;
}

/** เส้นทางเดินจากตึกหนึ่งไปอีกตึก */
export function boardRoute(c: GameContent, from: string, to: string): BoardRoute {
  const spots = boardSpots(c);
  const a = spots.find((s) => s.id === from);
  const b = spots.find((s) => s.id === to);
  if (!a || !b || a.id === b.id)
    return { points: a ? [{ x: a.x, y: a.y }] : [], minutes: 0, blocks: 0 };
  const path = nodePath(a.door, b.door);
  return {
    points: [
      { x: a.x, y: a.y },
      ...path.nodes.map((n) => ({ ...boardNodes[n] })),
      { x: b.x, y: b.y },
    ],
    minutes: MINUTES_TO_DOOR * 2 + path.minutes,
    blocks: path.nodes.length - 1,
  };
}

/** ชั่วโมงทำงานในตึก (งานใหญ่ใช้เวลานานกว่า) */
export function jobHours(c: GameContent, methodId: string): number {
  const m = c.methods.find((x) => x.id === methodId);
  return m ? 2 + m.level : 0;
}

/** ตัวหมากควรอยู่ที่ไหนตามขั้นของวัน */
export function boardSpotOf(s: GameState): string {
  const job = s.todayMethodId;
  switch (s.phase) {
    case 'invest':
    case 'call':
    case 'event':
      return job ?? 'home';
    case 'launder':
      return 'bank';
    case 'shop':
      return 'market';
    case 'escape':
      return 'police';
    default:
      return 'home';
  }
}

/** เวลาบนนาฬิกาของวันตอนนี้ (นาทีนับจากเที่ยงคืน) เริ่ม 08:00 ที่บ้าน ใช้แสดงผลเท่านั้น */
export function boardClock(c: GameContent, s: GameState): number {
  const start = 8 * 60;
  const job = s.todayMethodId;
  const at = boardSpotOf(s);
  if (s.phase === 'plan' || s.phase === 'ended' || !job) {
    if (s.phase === 'launder' || s.phase === 'shop') {
      const toBank = boardRoute(c, 'home', 'bank').minutes;
      return start + toBank + (at === 'market' ? 60 + boardRoute(c, 'bank', 'market').minutes : 0);
    }
    return start;
  }
  let t = start + boardRoute(c, 'home', job).minutes;
  if (at === job || at === 'police')
    return t + (s.phase === 'event' || at === 'police' ? jobHours(c, job) * 60 : 0);
  t += jobHours(c, job) * 60 + boardRoute(c, job, 'bank').minutes;
  if (at === 'bank') return t;
  return t + 60 + boardRoute(c, 'bank', 'market').minutes;
}

export const clockText = (minutes: number): string =>
  `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
