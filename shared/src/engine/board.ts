// กระดานเมือง: ผังเมืองที่สร้างจากงานรายวัน + สถานที่สำคัญของเมือง ตัวหมากเดินตามถนนระหว่างจุดต่างๆ ของวัน
// เป็นข้อมูลแสดงผลล้วน ไม่ใช้ RNG และไม่แก้ state จึงไม่กระทบเซฟ การ replay หรือคะแนน
// พิกัดเป็น % ของกระดานแนวตั้งสัดส่วน 3:5 (กว้าง 100 สูง 100) ใช้ร่วมกับภาพพื้น board--map
//
// ผังเมือง "เมืองซอยไทยยามค่ำ" 5 ย่านเรียงจากบนลงล่าง:
//   ย่านราชการ (ศูนย์ราชการ พรรคการเมือง โรงพัก ค่ายทหาร) → ถนนใหญ่ + รางรถไฟฟ้ายกระดับ
//   ย่านตึกสูง (คอลเซ็นเตอร์ ตึกเช่าเซิร์ฟเวอร์ ห้องสัมมนา บ่อนออนไลน์)
//   สวนกลางเมือง (สวนสาธารณะ วัด มูลนิธิ คาเฟ่ โรงเรียนอาชญากร)
//   ย่านตลาดและโกดัง (ห้องแพ็กของ แผงกล่องสุ่ม สนามบอล สตูดิโอพากย์)
//   ริมคลอง (บ้านเช่า ตลาดมืด ธนาคาร สถานีรถไฟฟ้าใต้)
import type { GameContent } from '../types/content';
import type { GameState } from '../types/state';

/** สัดส่วนกระดาน กว้าง:สูง */
export const BOARD_ASPECT = '3 / 5';

/** แยก/หัวมุมถนน */
export const boardNodes = {
  a1: { x: 20, y: 25 },
  a2: { x: 50, y: 25 },
  a3: { x: 80, y: 25 },
  b1: { x: 20, y: 44 },
  b2: { x: 50, y: 44 },
  b3: { x: 80, y: 44 },
  c1: { x: 20, y: 62 },
  c2: { x: 50, y: 62 },
  c3: { x: 80, y: 62 },
  d1: { x: 20, y: 79 },
  d2: { x: 50, y: 79 },
  d3: { x: 80, y: 79 },
  e1: { x: 12, y: 95 },
  e2: { x: 50, y: 96 },
  e3: { x: 88, y: 95 },
} as const;
export type BoardNode = keyof typeof boardNodes;

/**
 * ถนน: ถนนใหญ่ (avenue) ซอย (soi) ทางเดินในสวน (park) ถนนเลียบคลอง (canal)
 * และรถไฟฟ้ายกระดับ (bts) ที่เชื่อมสถานีเหนือกับสถานีใต้ เร็วที่สุดในเมือง
 */
export type RoadKind = 'avenue' | 'soi' | 'park' | 'canal' | 'bts';
export const boardRoads: readonly { a: BoardNode; b: BoardNode; kind: RoadKind }[] = [
  { a: 'a1', b: 'a2', kind: 'avenue' },
  { a: 'a2', b: 'a3', kind: 'avenue' },
  { a: 'b1', b: 'b2', kind: 'soi' },
  { a: 'b2', b: 'b3', kind: 'soi' },
  { a: 'c1', b: 'c2', kind: 'soi' },
  { a: 'c2', b: 'c3', kind: 'soi' },
  { a: 'd1', b: 'd2', kind: 'avenue' },
  { a: 'd2', b: 'd3', kind: 'avenue' },
  { a: 'a1', b: 'b1', kind: 'soi' },
  { a: 'a2', b: 'b2', kind: 'soi' },
  { a: 'a3', b: 'b3', kind: 'soi' },
  { a: 'b1', b: 'c1', kind: 'soi' },
  { a: 'b3', b: 'c3', kind: 'soi' },
  { a: 'b2', b: 'c2', kind: 'park' },
  { a: 'b1', b: 'c2', kind: 'park' },
  { a: 'b3', b: 'c2', kind: 'park' },
  { a: 'c1', b: 'd1', kind: 'soi' },
  { a: 'c2', b: 'd2', kind: 'soi' },
  { a: 'c3', b: 'd3', kind: 'soi' },
  { a: 'd1', b: 'e1', kind: 'soi' },
  { a: 'd2', b: 'e2', kind: 'soi' },
  { a: 'd3', b: 'e3', kind: 'soi' },
  { a: 'e1', b: 'e2', kind: 'canal' },
  { a: 'e2', b: 'e3', kind: 'canal' },
  { a: 'a1', b: 'd3', kind: 'bts' },
];

/** ย่านของเมือง (ป้ายบนกระดาน ขอบโซน และให้วาดบรรยากาศแต่ละย่าน)
 *  zone = กรอบของย่าน (% ของกระดาน) ตึกทุกหลังของย่านต้องอยู่ในกรอบนี้ */
export const boardDistricts = [
  { id: 'civic', label: 'ย่านราชการ', x: 50, y: 2, zone: { x: 1, y: 0.8, w: 98, h: 25.2 } },
  { id: 'towers', label: 'ย่านตึกสูง', x: 50, y: 28, zone: { x: 1, y: 26.6, w: 98, h: 15.4 } },
  { id: 'park', label: 'สวนกลางเมือง', x: 50, y: 45, zone: { x: 1, y: 42.6, w: 98, h: 20.6 } },
  {
    id: 'market',
    label: 'ย่านตลาดและโกดัง',
    x: 50,
    y: 64.8,
    zone: { x: 1, y: 63.8, w: 98, h: 16.4 },
  },
  { id: 'canal', label: 'ริมคลอง', x: 50, y: 81.8, zone: { x: 1, y: 80.8, w: 98, h: 18.4 } },
] as const;
export type DistrictId = (typeof boardDistricts)[number]['id'];

export type FixedSpot = 'home' | 'bank' | 'market' | 'police';
/** สถานที่สำคัญของเมือง (ตอนนี้แสดงบนแผนที่และบอกว่าใช้ทำอะไร กติกาเปิดใช้ในอัปเดตเวลาเมือง) */
export type LandmarkId =
  | 'park'
  | 'bts_north'
  | 'bts_south'
  | 'army'
  | 'server_tower'
  | 'crime_school'
  | 'party_hq'
  | 'gov_good'
  | 'gov_bad';
export type SpotKind = 'job' | 'fixed' | 'landmark';

export interface BoardSpot {
  id: string;
  kind: SpotKind;
  /** ตำแหน่งที่วาดตึก (% ของกระดาน) */
  x: number;
  y: number;
  /** ทางเข้าตึก: แยกที่ตึกหันหน้าไปหา */
  door: BoardNode;
  /** ชื่อป้ายตึก */
  label: string;
  district: DistrictId;
  /** ใช้ทำอะไร (สถานที่สำคัญ) */
  info?: string;
  /** ตึกใหญ่ วาดกว้างกว่าปกติ */
  big?: boolean;
  /** งานในตึกนี้ */
  methodId?: string;
}

type At = Omit<BoardSpot, 'id' | 'kind' | 'methodId'>;
/** ผังตึกของงาน 10 งาน จัดเป็นย่านตามประเภทงาน */
const jobLayout: Record<string, At> = {
  call_center: { x: 11, y: 34, door: 'b1', label: 'คอลเซ็นเตอร์', district: 'towers' },
  ponzi: { x: 65, y: 34, door: 'b2', label: 'สัมมนาเหรียญลม', district: 'towers' },
  gambling: { x: 89, y: 34, door: 'b3', label: 'บ่อนออนไลน์', district: 'towers' },
  merit: { x: 11, y: 53, door: 'c1', label: 'วัดงานบุญ', district: 'park' },
  foundation: { x: 30, y: 57, door: 'c1', label: 'มูลนิธิ', district: 'park' },
  romance: { x: 72, y: 59, door: 'c3', label: 'คาเฟ่หาคู่', district: 'park' },
  fake_shop: { x: 11, y: 71, door: 'd1', label: 'ห้องแพ็กของ', district: 'market' },
  mystery_stall: { x: 35, y: 71, door: 'd2', label: 'แผงกล่องสุ่ม', district: 'market' },
  soi_football: { x: 65, y: 72, door: 'd2', label: 'สนามบอลโกดัง', district: 'market' },
  cat_dub: { x: 89, y: 71, door: 'd3', label: 'สตูดิโอพากย์', district: 'market' },
};
const fixedLayout: Record<FixedSpot, At> = {
  police: { x: 65, y: 8, door: 'a3', label: 'สถานีตำรวจ', district: 'civic' },
  home: { x: 11, y: 87, door: 'e1', label: 'บ้านเช่า', district: 'canal' },
  market: { x: 35, y: 88, door: 'e2', label: 'ตลาดมืด', district: 'canal' },
  bank: { x: 65, y: 88, door: 'e2', label: 'ธนาคาร', district: 'canal' },
};
const landmarkLayout: Record<LandmarkId, At> = {
  gov_good: {
    x: 11,
    y: 6,
    door: 'a1',
    label: 'ศูนย์ราชการ',
    district: 'civic',
    info: 'ข้าราชการตงฉิน: ขอใบอนุญาตจริงได้ แต่ตรวจเข้ม ถ้าเอกสารไม่ครบจะส่งเรื่องให้สารวัตร',
  },
  gov_bad: {
    x: 11,
    y: 21,
    door: 'a1',
    label: 'ห้องหลังราชการ',
    district: 'civic',
    info: 'ข้าราชการเลว: รับซองแลกใบอนุญาตเร็ว ลด Heat ได้ทันที แต่ถ้าโดนสอบสวนจะลากคุณเข้าคดีด้วย',
  },
  party_hq: {
    x: 35,
    y: 7,
    door: 'a2',
    label: 'พรรคการเมือง',
    district: 'civic',
    big: true,
    info: 'ลงสมัครเป็นนักการเมือง: ต้องมีชื่อเสียงและเงินทุน ถ้าได้รับเลือกจะเปิดทางโกงงบโครงการ แต่ข่าวฉาวคือ Heat ก้อนใหญ่',
  },
  army: {
    x: 89,
    y: 8,
    door: 'a3',
    label: 'ค่ายทหาร',
    district: 'civic',
    big: true,
    info: 'เขตหวงห้าม: เดินผ่านตอน Heat สูงเสี่ยงโดนตรวจ แต่เส้นสายในค่ายช่วยเคลียร์คดีได้ (แพงมาก)',
  },
  bts_north: {
    x: 35,
    y: 20,
    door: 'a1',
    label: 'BTS เหนือ',
    district: 'civic',
    info: 'ขึ้นรถไฟฟ้าข้ามเมืองถึงสถานีใต้ในไม่กี่นาที เร็วกว่าเดินมาก',
  },
  bts_south: {
    x: 89,
    y: 86,
    door: 'd3',
    label: 'BTS ใต้',
    district: 'canal',
    info: 'ปลายทางรถไฟฟ้าใกล้ริมคลอง เดินต่อไปตลาดกับธนาคารได้ใกล้',
  },
  server_tower: {
    x: 35,
    y: 34,
    door: 'b2',
    label: 'ตึกเช่าเซิร์ฟเวอร์',
    district: 'towers',
    big: true,
    info: 'เช่าห้องตั้งเซิร์ฟเวอร์เปิดเว็บพนัน: เว็บพนันได้เงินมากขึ้นทุกวัน แต่ถ้าโดนบุกค้นเสียเครื่องทั้งหมด',
  },
  park: {
    x: 50,
    y: 53,
    door: 'b2',
    label: 'สวนสาธารณะ',
    district: 'park',
    big: true,
    info: 'เดินเล่นพักใจ Heat ลด และเจอคนในซอยได้ ทางเดินในสวนเป็นทางลัดผ่านกลางเมือง',
  },
  crime_school: {
    x: 89,
    y: 47,
    door: 'c3',
    label: 'โรงเรียนอาชญากร',
    district: 'park',
    info: 'ลงเรียนคอร์สมุกต้มตุ๋น: จ่ายค่าเรียนแลกความถนัดงานใหม่ แต่รุ่นพี่ในโรงเรียนอาจเป็นสายตำรวจ',
  },
};
/** ที่ว่างสำรองสำหรับงานที่เพิ่มทีหลัง */
const spare: At[] = [
  { x: 36, y: 79, door: 'd2', label: '', district: 'market' },
  { x: 64, y: 79, door: 'd2', label: '', district: 'market' },
  { x: 36, y: 95, door: 'e2', label: '', district: 'canal' },
];
export const fixedSpots: readonly FixedSpot[] = ['home', 'bank', 'market', 'police'];
export const landmarkSpots = Object.keys(landmarkLayout) as LandmarkId[];

/** ตึกทั้งหมดบนกระดาน: งานทุกงานจาก content.methods มีตึกของตัวเอง + จุดประจำ + สถานที่สำคัญ */
export function boardSpots(c: GameContent): BoardSpot[] {
  const out: BoardSpot[] = [
    ...fixedSpots.map((id) => ({ id, kind: 'fixed' as const, ...fixedLayout[id] })),
    ...landmarkSpots.map((id) => ({ id, kind: 'landmark' as const, ...landmarkLayout[id] })),
  ];
  let free = 0;
  for (const m of c.methods) {
    const known = jobLayout[m.id];
    const slot = spare[free++ % spare.length] ?? {
      x: 50,
      y: 79,
      door: 'd2' as BoardNode,
      label: '',
      district: 'market' as const,
    };
    const at = known ?? { ...slot, label: m.name.th };
    out.push({ id: m.id, kind: 'job', methodId: m.id, ...at });
  }
  return out;
}

/** ของประดับฉาก (ต้นไม้ เสาไฟ เรือ ฯลฯ) ภาพพื้นจริงจะวาดรวมไว้ ชั้นนี้ใช้ตอนยังไม่มีภาพ */
export type DecorKind =
  'tree' | 'pond' | 'lamp' | 'boat' | 'fence' | 'billboard' | 'stall' | 'flag';
export const boardDecor: readonly { kind: DecorKind; x: number; y: number }[] = [
  { kind: 'tree', x: 41, y: 47 },
  { kind: 'tree', x: 59, y: 47 },
  { kind: 'tree', x: 42, y: 60 },
  { kind: 'tree', x: 58, y: 60 },
  { kind: 'pond', x: 50, y: 58 },
  { kind: 'tree', x: 3, y: 62 },
  { kind: 'fence', x: 78, y: 15 },
  { kind: 'fence', x: 97, y: 15 },
  { kind: 'flag', x: 96, y: 2 },
  { kind: 'billboard', x: 65, y: 18 },
  { kind: 'lamp', x: 35, y: 25 },
  { kind: 'lamp', x: 65, y: 25 },
  { kind: 'lamp', x: 35, y: 79 },
  { kind: 'lamp', x: 65, y: 79 },
  { kind: 'stall', x: 22, y: 95 },
  { kind: 'stall', x: 48, y: 94 },
  { kind: 'boat', x: 30, y: 99 },
  { kind: 'boat', x: 72, y: 99 },
];

/** รถในเมืองที่วิ่งวนให้เมืองมีชีวิต (ลำดับแยกที่วิ่งผ่าน วนกลับจุดแรก) */
export const boardTraffic: readonly {
  kind: 'tuktuk' | 'motorbike' | 'train' | 'patrol';
  loop: BoardNode[];
}[] = [
  { kind: 'train', loop: ['a1', 'd3'] },
  { kind: 'tuktuk', loop: ['a1', 'a2', 'a3', 'b3', 'b2', 'b1'] },
  { kind: 'motorbike', loop: ['d1', 'd2', 'd3', 'e3', 'e2', 'e1'] },
  { kind: 'patrol', loop: ['a3', 'b3', 'c3', 'c2', 'b2', 'a2'] },
];

export interface Point {
  x: number;
  y: number;
}

/** นาทีเดินต่อระยะ 1% ของกระดาน แยกตามชนิดถนน รถไฟฟ้าคิดเป็นเวลารอรถ + วิ่ง */
const pace: Record<RoadKind, number> = { avenue: 0.9, soi: 1.1, park: 1, canal: 0.8, bts: 0.15 };
const BTS_WAIT = 6;
/** นาทีเดินจากตึกถึงแยกหน้าตึก */
export const MINUTES_TO_DOOR = 8;
/** นาทีเดินเฉลี่ยต่อช่วงถนนหนึ่งช่วง (ใช้บอกผู้เล่นคร่าวๆ) */
export const MINUTES_PER_BLOCK = 25;

const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
const roadMinutes = (a: BoardNode, b: BoardNode, kind: RoadKind) =>
  Math.round(dist(boardNodes[a], boardNodes[b]) * pace[kind]) + (kind === 'bts' ? BTS_WAIT : 0);

/** เส้นทางที่ใช้เวลาน้อยที่สุดระหว่างแยก (Dijkstra บนกราฟถนน) */
function nodePath(
  from: BoardNode,
  to: BoardNode,
): { nodes: BoardNode[]; minutes: number; bts: boolean } {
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
  const bts = nodes.some((n, i) => {
    const m = nodes[i + 1];
    return (
      !!m &&
      boardRoads.some(
        (r) => r.kind === 'bts' && ((r.a === n && r.b === m) || (r.a === m && r.b === n)),
      )
    );
  });
  return { nodes, minutes: best.get(to) ?? 0, bts };
}

export interface BoardRoute {
  points: Point[];
  minutes: number;
  /** จำนวนช่วงถนน (ใช้นับก้าวของแอนิเมชัน) */
  blocks: number;
  /** เส้นทางนี้นั่งรถไฟฟ้า */
  bts: boolean;
}

/** เส้นทางเดินจากตึกหนึ่งไปอีกตึก */
export function boardRoute(c: GameContent, from: string, to: string): BoardRoute {
  const spots = boardSpots(c);
  const a = spots.find((s) => s.id === from);
  const b = spots.find((s) => s.id === to);
  if (!a || !b || a.id === b.id)
    return { points: a ? [{ x: a.x, y: a.y }] : [], minutes: 0, blocks: 0, bts: false };
  const path = nodePath(a.door, b.door);
  return {
    points: [
      { x: a.x, y: a.y },
      ...path.nodes.map((n) => ({ ...boardNodes[n] })),
      { x: b.x, y: b.y },
    ],
    minutes: MINUTES_TO_DOOR * 2 + path.minutes,
    blocks: path.nodes.length - 1,
    bts: path.bts,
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
