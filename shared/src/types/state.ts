import type {
  CallerKind,
  CallerTell,
  CardId,
  CharacterId,
  DangerSignId,
  EndReason,
  EndingId,
  EventId,
  GangLevel,
  MethodId,
  NewsId,
  PitchId,
  ShopItemId,
  VictimId,
  Weakness,
} from './content';

/**
 * ลำดับขั้นในหนึ่งวัน
 * plan → invest → (call) → event → launder → shop → plan ของวันถัดไป
 * Heat ถึง 100 เมื่อไหร่ → escape
 */
export type DayPhase =
  'plan' | 'invest' | 'call' | 'event' | 'launder' | 'shop' | 'escape' | 'ended';

export interface Henchman {
  recruit?: string;
  id: string;
  /** โบนัสรายได้ % */
  skill: number;
  /** 0–100 ต่ำมากเสี่ยงซัดทอด */
  loyalty: number;
  wage: number;
}

export interface Modifier {
  target: 'income' | 'heat';
  methodId?: MethodId;
  pct: number;
  daysLeft: number;
}

export interface RomanceState {
  /** ความผูกพันของเหยื่อ ยิ่งสูงยิ่งโอนเยอะ */
  bond: number;
  idleDays: number;
}

/** เหยื่อที่สุ่มประกอบขึ้นสำหรับสายนี้ (เก็บเป็น index ของชิ้นส่วนใน data) */
export interface CallVictim {
  /** รูปหน้าตา (id ใน content.victims) */
  portrait: VictimId;
  nameIdx: number;
  jobIdx: number;
  traitIdx: number;
  age: number;
  weakness: Weakness;
  wealth: number;
  /** คนจริงๆ ที่อยู่ปลายสาย (ไม่ส่งให้ UI รู้ก่อน — UI เห็นแค่ tell) */
  kind?: CallerKind;
  /** ประโยคพิรุธที่ได้ยิน */
  tell?: { kind: CallerTell; idx: number };
}

export interface CallState {
  victim: CallVictim;
  /** มุก 3 ตัวเลือก */
  pitchIds: PitchId[];
}

/** ขั้นตอนของโหมดหนีตำรวจ */
export interface EscapeState {
  step: 'disguise' | 'route' | 'event' | 'bribe' | 'qte' | 'custody';
  /** % โอกาสรอดที่สะสมจากการเลือก (ก่อนบวกเส้นทาง) */
  bonus: number;
  disguiseId?: string;
  routeId?: string;
  eventId?: string;
  eventChoice?: number;
  bribe?: 'none' | 'good' | 'bad';
}

/** สถานะเฉพาะของแต่ละวิธีโกง */
export interface MethodState {
  /** ทำติดกันกี่วัน (แชร์ลูกโซ่) */
  streak: number;
  /** มาตรวัดชาวเน็ตขุด 0–100 (มูลนิธิ) */
  exposure: number;
  /** ปิดใช้งานถึงวันนี้ (รวม) */
  cooldownUntil: number;
}

export interface DayLog {
  /** รับงานด่วนวันนี้ (กติกา 1.1) */
  rush?: boolean;
  /** เงินเข้า/ออกของวันนี้แยกตามที่มา (บวก = เข้า, ลบ = ออก) ใช้ทำสรุปบัญชี */
  flow?: Partial<Record<FlowKind, number>>;
  evidence?: number;
  raid?: 'raid' | 'warned' | 'decoy';
  relief?: 'mascot' | 'stage' | 'favor';
  liveCat?: 'lift' | 'stay' | 'sale';
  natFirstPay?: boolean;
  /** เมืองคลองแสง: วันนี้เดินไปไหนมาบ้าง */
  trip?: TripLog;
  opening?: 'mother' | 'guild' | 'parcel';
  recruits?: string[];
  interview?: 'henchman' | 'cat';
  repeatableCost?: number;
  day: number;
  methodId: MethodId | null;
  income: number;
  heatGained: number;
  events: EventId[];
  launderCardId: CardId | null;
  launderSuccess: boolean | null;
  laundered: number;
}

/** ผลล่าสุดที่ UI เอาไปแสดง (ข้อความ + ตัวเลขที่เปลี่ยน) */
export interface LastResult {
  kind:
    | 'resolve'
    | 'call'
    | 'event'
    | 'launder'
    | 'escape'
    | 'romanceFled'
    | 'levelUp'
    | 'viral'
    | 'exposed'
    | 'ponziCrash'
    | 'news'
    | 'offer'
    | 'missionDone'
    | 'missionFail'
    | 'baited'
    | 'sting'
    | 'hangup'
    | 'evidence'
    | 'raid'
    | 'caseMove'
    | 'soiShaped'
    | 'soiMemory'
    | 'town';
  textKey?: string;
  dirtyCash?: number;
  cleanCash?: number;
  heat?: number;
  success?: boolean;
}

/** สถานที่ในเมืองคลองแสง (กติกา town1) */
export type TownPlaceId =
  'home' | 'park' | 'army' | 'police' | 'bts' | 'civic' | 'market' | 'school' | 'server';
export type TownActId =
  | 'nap'
  | 'stroll'
  | 'tipoff'
  | 'permit'
  | 'bribe'
  | 'campaign'
  | 'connection'
  | 'study'
  | 'rent'
  | 'wash'
  | 'shop';

export interface TownState {
  /** อยู่ที่ไหนตอนนี้ */
  at: TownPlaceId;
  /** นาทีของวัน (480 = 08:00, 1440 = เที่ยงคืน) */
  clock: number;
  /** กิจกรรมที่ทำไปแล้ววันนี้ */
  used: TownActId[];
  /** ฝีมือจากโรงเรียนอาชญากร */
  skill: number;
  /** ติดสายข้าราชการเลวกี่ซอง */
  ties: number;
  permit?: boolean;
  seat?: boolean;
  serverUntil?: number;
  serverSince?: number;
  connectionDay?: number;
  /** คืนนี้นอนข้างทาง */
  rough?: boolean;
  /** วันนี้โดนด่านตำรวจจำหน้าแล้ว */
  spotted?: boolean;
  /** บันทึกการเดินทางของวันนี้ (ใช้เล่าข่าวพรุ่งนี้) */
  today?: TownDay;
}

export interface TownDay {
  /** ที่ที่ไปตามลำดับ เริ่มจากที่ตื่น */
  path: TownPlaceId[];
  /** นาทีที่ใช้เดินทางทั้งวัน */
  walked: number;
  detours: number;
  /** นาทีที่เสียเพิ่มเพราะอ้อมด่าน */
  detourExtra: number;
  bts: number;
  /** เวลาที่ไปถึงตลาดครั้งล่าสุด */
  marketAt?: number;
  /** ผลเด่นของวัน (textKey ของผลในเมือง) */
  notes: string[];
}

/** สรุปการเดินทางของวัน ติดไปกับบันทึกของวันนั้น */
export interface TripLog extends TownDay {
  /** เวลาที่เข้านอน */
  end: number;
  sleptAt: TownPlaceId;
  spotted: boolean;
  missedWash?: { dirty: number; reason: 'detour' | 'late' | 'skipped' };
  /** เรื่องตอนกลางคืน (เว็บพนัน งบโครงการ ข่าวฉาว) */
  night: string[];
}

export type SoiPlaceId = 'market' | 'temple' | 'field' | 'dorm' | 'mookata';
export type SoiForm = 'patron' | 'local' | 'show';
export type SoiNpcId = 'jae' | 'uncle' | 'coach' | 'auntie' | 'hia';
export type EvidenceKind =
  | 'shift'
  | 'sting'
  | 'clip'
  | 'exposed'
  | 'crash'
  | 'paper'
  | 'witness'
  | 'decoy'
  | 'contraband'
  | 'victim'
  | 'oldcase';

/** หมวดเงินในสรุปบัญชี */
export type FlowKind =
  'job' | 'gear' | 'events' | 'launder' | 'shop' | 'wages' | 'escape' | 'other';

/** เหยื่อที่จะกลับมาหา (กติกา 1.2) */
export interface VictimReturn {
  eventId: string;
  /** งานที่หลอกเขา */
  methodId: string;
  /** วันที่หลอกสำเร็จ */
  from: number;
  /** วันที่จะกลับมา */
  day: number;
  /** เงินที่ได้จากเขา */
  take: number;
}

/** 1.0: ซอยมีชีวิต สถานที่เปลี่ยนตามการตัดสินใจ และคนในซอยจำได้ */
export interface SoiState {
  places: Record<SoiPlaceId, { visits: number; form?: SoiForm }>;
  /** ความรู้สึกของเพื่อนบ้าน −3 ถึง 3 */
  rep: Record<SoiNpcId, number>;
  /** สถานที่ที่รอให้ผู้เล่นเลือกว่าจะเปลี่ยนเป็นอะไร */
  pendingShape?: SoiPlaceId;
  /** นัดชนกันของวันนี้ */
  appointment?: { day: number; npcs: [SoiNpcId, SoiNpcId] };
  kept?: { day: number; npc: SoiNpcId; missed?: SoiNpcId }[];
  shapedDays?: { day: number; place: SoiPlaceId; form: SoiForm }[];
}

export interface Evidence {
  id: number;
  kind: EvidenceKind;
  weight: number;
  day: number;
  methodId?: string;
}

/** 1.0: บอร์ดหลักฐานของสารวัตรหมูกระทะ */
export interface SoiCase {
  evidence: Evidence[];
  nextId: number;
  /** น้ำหนักคดีสูงสุดที่เคยถึง */
  peak: number;
  raids: number;
  lastRaidDay?: number;
  actedDay?: number;
  tipoffDay?: number;
}

/** 1.0: ตลาดมืดของคืนนี้ */
export interface MarketState {
  day: number;
  offers: ShopItemId[];
  /** ดีลเถื่อนของเฮียโต้ง */
  deal: ShopItemId | null;
  dealBought?: boolean;
  bought: ShopItemId[];
  /** ของที่จองไว้ให้วางคืนพรุ่งนี้ */
  hold?: ShopItemId;
}

export interface GameState {
  soi?: SoiState;
  case?: SoiCase;
  market?: MarketState;
  careers?: Record<
    string,
    {
      branch: 'face' | 'boss';
      since: number;
      decision?: 'patron' | 'local' | 'talent';
      finale?: 'fee' | 'credit';
    }
  >;
  favorDay?: number;
  advanceDay?: number;
  maxDays: number;
  scoutedDay?: number;
  version: 2;
  seed: string;
  /** สถานะภายในของ RNG (uint32) */
  rng: number;
  day: number;
  /** ปฏิทินของรอบนี้: วันที่ 1 ของเกมตรงกับวันที่เท่าไหร่ เดือนอะไร */
  startMonth: number;
  startDate: number;
  phase: DayPhase;
  characterId: CharacterId;
  gangLevel: GangLevel;
  dirtyCash: number;
  cleanCash: number;
  /** ยอดฟอกสำเร็จสะสม ใช้คำนวณระดับแก๊ง */
  totalLaundered: number;
  heat: number;
  fame: number;
  /** ซ่อนจากผู้เล่น — ใช้ toPublicView ก่อนส่งให้ UI */
  karma: number;
  henchmen: Henchman[];
  nextHenchmanId: number;
  modifiers: Modifier[];
  /** ไอเท็มรายวันที่ซื้อในวันนี้ */
  dailyItems: Record<ShopItemId, number>;
  /** อัปเกรดถาวรที่ซื้อแล้ว */
  upgrades: Record<ShopItemId, number>;
  todayMethodId: MethodId | null;
  /** ทำงานติดกันกี่วัน (วันพักรีเซ็ต) */
  workStreak: number;
  romance: RomanceState;
  methodState: Record<MethodId, MethodState>;
  call: CallState | null;
  /** ข่าวประจำสัปดาห์ที่มีผลอยู่ */
  news: { id: NewsId; untilDay: number } | null;
  /** อยู่ระหว่างหนีตำรวจ */
  escape: EscapeState | null;
  /** ข้อเสนอของวันนี้ */
  offer: { id: string; accepted: boolean } | null;
  /** ภารกิจจากเฮียใหญ่ที่รับไว้ */
  mission: { offerId: string; progress: number } | null;
  /** เหตุการณ์ต่อเนื่องที่ถูกนัดไว้ */
  scheduled: { eventId: EventId; day: number }[];
  pendingEvents: EventId[];
  seenEvents: EventId[];
  launderOffer: CardId[];
  /** ฟอกพังติดกันกี่ครั้ง (ใช้คิดดวงชดเชย) — ไม่มี = 0 */
  launderFailStreak?: number;
  /** เงินสะอาดที่กำลังทยอยเข้า (การ์ดทยอยเข้า) วันละงวด */
  washQueue?: { day: number; amount: number; cardId: CardId }[];
  /** การ์ดที่โผล่เมื่อวาน (กันโผล่ซ้ำ) */
  lastWashOffer?: CardId[];
  /** เงินที่ระบบย้ายเองระหว่าง action (ใช้แยกหมวดในสรุปบัญชี) */
  flowNote?: Partial<Record<FlowKind, number>>;
  flags: string[];
  escapes: number;
  methodsUsed: MethodId[];
  /** สถิติสำหรับ achievement */
  stats: {
    specialChoices: number;
    maxPonziStreak: number;
    launderOk: number;
    /** จำนวนวันที่จบวันด้วย Heat สูง (กติกา 1.1) */
    edgeDays?: number;
    /** Heat สูงสุดตอนจบวันที่รอดมาได้ (กติกา 1.1) */
    peakHeat?: number;
  };
  /** เงินที่เปลี่ยนก่อนเลือกแผนของวัน รอรวมเข้าบันทึกของวันนั้น */
  preFlow?: Partial<Record<FlowKind, number>>;
  /** ใช้ย้อนวันไปแล้วกี่ครั้ง (ทำได้ครั้งเดียวต่อรอบ) */
  rewinds?: number;
  /** เมืองคลองแสง (กติกา town1) */
  town?: TownState;
  /** เหยื่อที่นัดกลับมาหา (กติกา 1.2) */
  returns?: VictimReturn[];
  history: DayLog[];
  originStory?: { reply: 'help' | 'later'; followedUpOn?: number };
  lastResults: LastResult[];
  end: {
    reason: EndReason;
    endingId: EndingId;
    dangerSignIds: DangerSignId[];
    score: number;
  } | null;
}

/** การกระทำของผู้เล่น — server เก็บเป็น action log เพื่อ replay */
export type Action =
  | { t: 'shapePlace'; place: SoiPlaceId; form: SoiForm }
  | { t: 'appointment'; npc: SoiNpcId }
  | { t: 'caseMove'; kind: 'burn' | 'decoy' | 'tipoff'; evidenceId?: number }
  | { t: 'specialize'; methodId: string; branch: 'face' | 'boss' }
  | { t: 'careerFinale'; methodId: string; choice: 'fee' | 'credit' }
  | { t: 'careerDecision'; methodId: string; choice: 'patron' | 'local' | 'talent' }
  | { t: 'relief'; job: 'mascot' | 'stage' | 'advance' | 'favor' }
  | { t: 'replyOrigin'; reply: 'help' | 'later' }
  | { t: 'readOrigin' }
  | {
      t: 'choosePlan';
      methodId: MethodId | null;
      opening?: true | undefined;
      rush?: true | undefined;
    }
  | { t: 'invest'; itemId: ShopItemId }
  | { t: 'acceptOffer' }
  | { t: 'scoutNews' }
  | { t: 'confirmInvest' }
  | { t: 'callPitch'; pitchId: PitchId }
  | { t: 'callHangup' }
  | { t: 'eventChoice'; choiceIdx: number }
  | { t: 'launder'; cardId: CardId | null }
  | { t: 'buy'; itemId: ShopItemId }
  | { t: 'shopDeal' }
  | { t: 'shopHold'; itemId: ShopItemId }
  | { t: 'endDay' }
  | { t: 'escapeDisguise'; id: string }
  | { t: 'escapeRoute'; id: string }
  | { t: 'escapeEvent'; choiceIdx: number }
  | { t: 'escapeBribe'; pay: boolean }
  | { t: 'escapeQte'; hits: number; custody?: true | undefined }
  | { t: 'escapeSurrender'; custody?: true | undefined }
  | { t: 'custodyVerdict'; answer: number[] | null }
  | { t: 'retire' }
  | { t: 'go'; place: TownPlaceId; detour?: true | undefined }
  | { t: 'townAct'; act: TownActId }
  | { t: 'leaveShop' }
  | { t: 'sleep' }
  /** ย้อนกลับไปต้นวัน (ประมวลผลใน replay เท่านั้น) */
  | { t: 'rewindDay' };

export type PublicGameState = Omit<GameState, 'karma' | 'rng'>;
