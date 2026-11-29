// กระดานซอย: ผังเมืองที่สร้างจากงานรายวัน ตัวหมากเดินตามถนนระหว่างจุดต่างๆ ของวัน
// เป็นข้อมูลแสดงผลล้วน ไม่ใช้ RNG และไม่แก้ state จึงไม่กระทบเซฟ การ replay หรือคะแนน
// พิกัดเป็น % ของกระดานสัดส่วน 3:4 (กว้าง 100 สูง 100) ใช้ร่วมกับภาพพื้น board--map
import type { GameContent } from '../types/content';
import type { GameState } from '../types/state';

/** แยกถนน: คอลัมน์ x และแถว y ของจุดตัด */
export const boardCols = [18, 50, 82] as const;
export const boardRows = [26, 52, 78] as const;
export type Crossing = `r${0 | 1 | 2}c${0 | 1 | 2}`;

export type FixedSpot = 'home' | 'bank' | 'market' | 'police';
export interface BoardSpot {
  id: string;
  /** ตำแหน่งที่วาดตึก (% ของกระดาน) */
  x: number;
  y: number;
  /** ทางเข้าตึก: แยกถนนที่ใกล้ที่สุด */
  door: Crossing;
  /** ชื่อป้ายตึก */
  label: string;
  /** งานในตึกนี้ (ไม่มี = จุดประจำ) */
  methodId?: string;
}

/** ผังตึก: 10 งาน + บ้าน ธนาคาร ตลาดมืด โรงพัก (งานใหม่ที่ยังไม่มีที่จะไปต่อท้ายในที่ว่าง) */
const layout: Record<string, Omit<BoardSpot, 'id' | 'methodId'>> = {
  gambling: { x: 14, y: 11, door: 'r0c0', label: 'บ่อนออนไลน์ชั้นสอง' },
  ponzi: { x: 50, y: 11, door: 'r0c1', label: 'ห้องสัมมนาเหรียญลม' },
  police: { x: 86, y: 11, door: 'r0c2', label: 'โรงพักซอย' },
  foundation: { x: 10, y: 39, door: 'r1c0', label: 'มูลนิธิช่วยตัวเอง' },
  call_center: { x: 34, y: 39, door: 'r1c1', label: 'ตึกคอลเซ็นเตอร์' },
  romance: { x: 66, y: 39, door: 'r1c1', label: 'คาเฟ่หาคู่ออนไลน์' },
  merit: { x: 90, y: 39, door: 'r1c2', label: 'ลานงานบุญ' },
  fake_shop: { x: 10, y: 65, door: 'r2c0', label: 'ห้องแพ็กของเพจ' },
  soi_football: { x: 34, y: 65, door: 'r2c1', label: 'สนามบอลหลังโกดัง' },
  mystery_stall: { x: 66, y: 65, door: 'r2c1', label: 'แผงกล่องสุ่ม' },
  cat_dub: { x: 90, y: 65, door: 'r2c2', label: 'สตูดิโอพากย์แมว' },
  home: { x: 14, y: 91, door: 'r2c0', label: 'บ้านเช่า' },
  market: { x: 50, y: 91, door: 'r2c1', label: 'ตลาดมืด' },
  bank: { x: 86, y: 91, door: 'r2c2', label: 'ธนาคาร' },
};
/** ที่ว่างสำรองสำหรับงานที่เพิ่มทีหลัง */
const spare: Omit<BoardSpot, 'id' | 'methodId' | 'label'>[] = [
  { x: 34, y: 18, door: 'r0c1' },
  { x: 66, y: 18, door: 'r0c1' },
  { x: 34, y: 86, door: 'r2c1' },
  { x: 66, y: 86, door: 'r2c1' },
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
    const slot = spare[free++ % spare.length] ?? { x: 50, y: 50, door: 'r1c1' as Crossing };
    const at = layout[m.id] ?? { ...slot, label: m.name.th };
    out.push({ id: m.id, methodId: m.id, ...at, label: layout[m.id] ? at.label : m.name.th });
  }
  return out;
}

export interface Point {
  x: number;
  y: number;
}
const crossingPoint = (k: Crossing): Point => ({
  x: boardCols[Number(k[3])] ?? 50,
  y: boardRows[Number(k[1])] ?? 50,
});

/** เดินระหว่างแยกตามถนนตาราง (แถวก่อนแล้วค่อยคอลัมน์ เหมือนเดินตามซอยจริง) */
function crossingsBetween(a: Crossing, b: Crossing): Crossing[] {
  const out: Crossing[] = [a];
  let r = Number(a[1]);
  let col = Number(a[3]);
  const tr = Number(b[1]);
  const tc = Number(b[3]);
  while (col !== tc) {
    col += col < tc ? 1 : -1;
    out.push(`r${r}c${col}` as Crossing);
  }
  while (r !== tr) {
    r += r < tr ? 1 : -1;
    out.push(`r${r}c${col}` as Crossing);
  }
  return out;
}

/** นาทีต่อหนึ่งช่วงถนน และนาทีเดินจากตึกถึงแยก */
export const MINUTES_PER_BLOCK = 25;
export const MINUTES_TO_DOOR = 10;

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
  const cross = crossingsBetween(a.door, b.door);
  const blocks = cross.length - 1;
  return {
    points: [{ x: a.x, y: a.y }, ...cross.map(crossingPoint), { x: b.x, y: b.y }],
    minutes: MINUTES_TO_DOOR * 2 + blocks * MINUTES_PER_BLOCK,
    blocks,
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
