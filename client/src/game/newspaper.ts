import {
  clockLabel,
  townPlaces,
  type DayLog,
  type GameContent,
  type GameState,
  type TripLog,
} from '@hts/shared';
import { newspaperMeme } from './memes';
import { openingStories } from './openingStories';
import type { Meme } from './memes';

export interface DailyArticle {
  day: number;
  headline: string;
  body: string;
  image: string;
  events: string[];
  caption: string;
  meme: Meme | null;
}

const headlines: Record<string, string> = {
  soi_football: 'ลีกปากซอยคนดูแน่นสนาม ลุงข้างโต๊ะยืนยัน “ไม่ได้ลุ้นบอล ลุ้นเก้าอี้พลาสติกว่าจะหักไหม”',
  mystery_stall: 'ร้านกล่องสุ่มขายดี ลูกค้ารีวิวห้าดาว “ของข้างในให้แฟน กล่องให้แมว คุ้มทั้งบ้าน”',
  cat_dub: 'คลิปแมวพากย์ไทยดังยกซอย คนจ้างถามคิวต่อไป เจ้าตัวนอนทับตารางงาน',
  fake_shop: 'พัสดุถึงมือ เปิดกล่องเจอแต่อากาศ ลูกค้าถาม “สั่งหม้อทอดหรือสั่งลม?”',
  romance: 'รักแท้แพ้ยอดโอน คนคุยอ่านแล้วเงียบ แต่สลิปยังอยู่',
  call_center: 'สายเรียกเข้าปริศนา ทำชาวเมืองไม่กล้ารับแม้แต่สายแม่',
  foundation: 'กล่องบริจาคสะเทือน ชาวเน็ตถามหาใบเสร็จพร้อมกัน',
  merit: 'งานบุญคนแน่นวัด พอถามยอดทำบุญ คนถือบัญชีหายไปไหน?',
  gambling: 'เหรียญดังทั้งซอย เจ้าของตู้บอกเป็นเสียงแห่งความหวัง',
  ponzi: 'ผลตอบแทนสูงจนปลาทองยังเลิกว่ายแล้วมาลงทุน',
};

/** Derive the paper from completed, public day logs. Never consume game RNG or reveal hidden state. */
export function dailyArticles(state: GameState, content: GameContent): DailyArticle[] {
  return state.history
    .filter((log) => log.day < state.day || state.phase === 'ended')
    .map((log) => articleFor(log, content));
}

const placeName = (id: string) => townPlaces.find((p) => p.id === id)?.label ?? id;
const baht = (n: number) => `฿${n.toLocaleString('th-TH')}`;
const span = (min: number) =>
  min >= 60 ? `${Math.floor(min / 60)} ชม.${min % 60 ? ` ${min % 60} นาที` : ''}` : `${min} นาที`;

/** เมืองคลองแสง: เล่าข่าวพรุ่งนี้จากเส้นทางที่เพิ่งเดิน (ไม่ใช้ RNG อ่านจากบันทึกของวันเท่านั้น) */
export function tripStory(trip: TripLog): {
  headline?: string;
  body?: string;
  image?: string;
  caption?: string;
  lines: string[];
} {
  const lines: string[] = [];
  const route = trip.path.map(placeName).join(' → ');
  lines.push(
    `เส้นทางเมื่อวาน: ${route} · เดินทางรวม ${span(trip.walked)}${trip.bts ? ` · นั่ง BTS ${trip.bts} เที่ยว` : ''}${trip.detours ? ` · อ้อมด่าน ${trip.detours} ครั้ง เสียเวลาเพิ่ม ${trip.detourExtra} นาที` : ''}`,
  );
  if (trip.night.includes('server'))
    lines.push('เว็บพนันในอาคารเช่าทำเงินเมื่อคืน เสียงพัดลมเซิร์ฟเวอร์ดังกว่าเสียงหมาเห่า');
  if (trip.night.includes('seat'))
    lines.push('งบโครงการถนนคลองแสงเบิกจ่ายแล้ว ส่วนถนนยังเป็นหลุมเหมือนเดิม');
  if (trip.path.length >= 5 || trip.walked >= 240)
    lines.push(`ตัวเอกเดินทั่วเมือง ${trip.path.length - 1} ที่ในวันเดียว รองเท้าแตะขาดคาเท้า`);
  const story = (headline: string, body: string, place: string) => ({
    headline,
    body,
    image: `town:${place}`,
    caption: placeName(place),
    lines,
  });
  const w = trip.missedWash;
  if (trip.night.includes('serverRaid'))
    return story(
      'ตำรวจบุกอาคารเช่าเซิร์ฟเวอร์กลางดึก ยึดเว็บพนันทั้งแร็ก',
      'เจ้าหน้าที่ขนเครื่องออกไปสามคันรถ ค่าเช่าที่จ่ายไปหายพร้อมเครื่อง ตอนนี้ห้องเช่าเหลือแต่ปลั๊กพ่วงกับกล่องข้าวมันไก่',
      'server',
    );
  if (trip.night.includes('scandal'))
    return story(
      'ข่าวฉาวผู้แทนเขตคลองแสง! งบโครงการหายไปไหน',
      'ชาวบ้านถือป้ายรอหน้าศาลาว่าการตั้งแต่เช้า ผู้แทนหายไปจากเก้าอี้ เหลือแต่ป้ายหาเสียงที่ยังยิ้มอยู่',
      'civic',
    );
  if (trip.night.includes('ties'))
    return story(
      'ข้าราชการห้องหลังโดนสอบ รายชื่อคนยัดซองหลุดออกมา',
      'ซองที่ยัดไว้กลับมาหาเจ้าของ สารวัตรได้รายชื่อมาเป็นปึก และชื่อคุณอยู่หน้าแรก',
      'civic',
    );
  if (w?.reason === 'detour')
    return story(
      `อ้อมด่านจนร้านทองปิด! เงินสด ${baht(w.dirty)} ต้องนอนค้างใต้หมอน`,
      `เมื่อวานคุณเลี่ยงด่านตำรวจ ${trip.detours} ครั้ง เสียเวลาเพิ่ม ${trip.detourExtra} นาที ไปถึงตลาด${trip.marketAt !== undefined ? ` ${clockLabel(trip.marketAt)}` : 'ไม่ทัน'} ร้านทองปิดไปตั้งแต่ 20:00 เงินสกปรก ${baht(w.dirty)} จึงยังอยู่กับคุณ วันนี้ต้องหาทางฟอกใหม่`,
      'market',
    );
  if (w?.reason === 'late')
    return story(
      `ร้านทองปิดก่อนไปถึง เงินสกปรก ${baht(w.dirty)} ยังค้างอยู่กับเรา`,
      trip.marketAt !== undefined
        ? `คุณเดินถึงตลาด ${clockLabel(trip.marketAt)} แต่ร้านทองปิด 20:00 เถ้าแก่ชี้ป้าย “พรุ่งนี้ค่อยมาใหม่” เงินทั้งก้อนเลยต้องนอนบ้านเดียวกับคุณอีกคืน`
        : 'วันนี้ไม่ได้แวะตลาดก่อนร้านทองปิด 20:00 เงินทั้งก้อนเลยต้องนอนบ้านเดียวกับคุณอีกคืน',
      'market',
    );
  if (trip.notes.includes('elected'))
    return story(
      'ผู้แทนหน้าใหม่ชนะเลือกตั้งคลองแสง สัญญาจะดูแลงบ “อย่างใกล้ชิด”',
      'ป้ายหาเสียงยังไม่ทันลอก งบโครงการก้อนแรกก็มีคนเตรียมกระเป๋ารอแล้ว',
      'civic',
    );
  if (trip.notes.includes('informant'))
    return story(
      'โรงเรียนอาชญากรเจอสาย! รุ่นพี่ในห้องส่งชื่อนักเรียนให้ตำรวจ',
      'คอร์สมุกต้มตุ๋นรุ่นนี้ได้ใบประกาศครบทุกคน และได้แฟ้มคดีคนละเล่มเป็นของแถม',
      'school',
    );
  if (trip.sleptAt !== 'home')
    return story(
      `พบคนนอนหลับข้าง${placeName(trip.sleptAt)} ตื่นมาอีกทีสิบโมง`,
      `เมื่อคืนคุณกลับบ้านไม่ทัน นอนข้าง${placeName(trip.sleptAt)} จนแม่ค้าเช้ามาปลุก วันนี้เริ่มสายกว่าคนอื่นสองชั่วโมง`,
      trip.sleptAt,
    );
  if (trip.notes.includes('permitDenied'))
    return story(
      'ช่องซื่อตรงตีกลับใบขออนุญาต ส่งแฟ้มให้สารวัตร',
      'เจ้าหน้าที่เปิดแฟ้มแล้วขมวดคิ้ว ใบขออนุญาตไม่ผ่าน แต่ชื่อคุณผ่านไปถึงโต๊ะสารวัตรแล้ว',
      'civic',
    );
  if (trip.spotted)
    return story(
      'ด่านตำรวจคลองแสงจดหน้าคนเดินผ่าน สารวัตรเริ่มจำได้',
      'คุณเดินผ่านด่านตอนตำรวจกำลังจับตาเมือง ไม่โดนเรียกตรวจ แต่หน้าคุณอยู่ในสมุดเล่มเล็กแล้ว',
      'police',
    );
  if (w?.reason === 'skipped')
    return {
      lines: [...lines, `เงินสกปรก ${baht(w.dirty)} ยังไม่ได้ฟอก ร้านทองเปิดถึง 20:00 แต่เมื่อวานไม่ได้แวะ`],
    };
  return { lines };
}

function articleFor(log: DayLog, content: GameContent): DailyArticle {
  const method = content.methods.find((m) => m.id === log.methodId);
  const money = (n: number) => n.toLocaleString('th-TH');
  const events = log.events
    .map((id) => content.events.find((e) => e.id === id)?.title.th)
    .filter((s): s is string => !!s);
  const trip = log.trip ? tripStory(log.trip) : null;
  if (trip) events.push(...trip.lines);
  const momShared = log.day === 1 && log.methodId === 'fake_shop';
  if (momShared)
    events.push('แม่: “แม่แชร์ร้านให้แล้วนะลูก” คุณ: “ขอบคุณนะแม่ แชร์ไปกลุ่มไหนอะ?” แม่: “กลุ่มเตือนภัยจ้ะ”');
  if (log.natFirstPay)
    events.push(
      'นัท: “เฮีย ขอหนังสือรับรองเงินเดือนหน่อย” เฮีย: “จะยื่นกู้เหรอ?” นัท: “เอาให้แม่ดูครับ แม่ไม่เชื่อว่าที่นี่จ่ายจริง”',
    );
  const headline = log.methodId
    ? (headlines[log.methodId] ?? 'เมืองนี้มีเรื่องเล่าใหม่อีกแล้ว')
    : 'เมืองเงียบผิดปกติ! ชาวบ้านรับสายแล้วไม่มีใครขายฝัน';
  const body = method
    ? `ผู้สื่อข่าวประจำซอยรายงานว่า งาน “${method.name.th}” วันนี้ทำเงินได้ ฿${money(log.income)} ค่า Heat เพิ่ม ${log.heatGained} หน่วย ${log.launderSuccess === true ? `ฟอกเงินได้ ฿${money(log.laundered)}` : log.launderSuccess === false ? 'ฟอกเงินพลาด คราวนี้คนทั้งซอยเริ่มซุบซิบ' : 'ยังไม่มียอดฟอกเงิน'}`
    : 'วันนี้ตัวเอกพักงาน ชาวเมืองจึงได้พักหายใจ แต่ข่าวลือในซอยยังไม่เคยหยุดพัก';
  return {
    day: log.day,
    headline,
    body,
    events,
    image: method ? `newsphoto:${method.id}` : 'icon:rest',
    caption: method ? method.name.th : 'วันพักของตัวเอก',
    meme: newspaperMeme(log),
    ...(method?.cleanIncome && {
      body: `ค่าพากย์วันนี้ ฿${money(log.income)} เข้ากระเป๋าเงินสะอาด ช่างเสียงเก็บไมค์แล้ว แต่นักแสดงยังนอนทับสายอยู่`,
    }),
    ...(momShared && { headline: 'เปิดร้านวันแรก แม่ช่วยแชร์ให้แล้ว', caption: 'ร้านดังในกลุ่มไลน์ของแม่' }),
    ...(log.natFirstPay && {
      headline: 'นัทได้เงินเดือนครั้งแรก ขอใบรับรองให้แม่ดู',
      image: 'shop:intern_nat',
      caption: 'น้องนัท เด็กฝึกงาน',
    }),
    ...(log.opening && {
      headline: openingStories[log.opening][log.methodId ? 'workNews' : 'quietNews'],
    }),
    ...(log.interview === 'henchman' && {
      headline: 'โฆษกปากซอยยืนยัน ยังไม่ทราบว่าบริษัททำอะไร',
      body: 'เมื่อวานคุณส่งลูกน้องออกกล้อง เขาขอให้สถานีขึ้นชื่อว่า “โฆษกประจำซอย” พอเจ๊ถามว่าบริษัททำอะไร เขาหันไปถามตากล้องอีกที คลิปดังข้ามคืน ทั้งแฟนคลับและสายตรวจกำลังตามหาเขา',
      image: 'scene:ev_reporter_aunt',
      caption: 'เจ๊ข่าวไวกับไมค์เจ้าปัญหา',
      meme: null,
    }),
    ...(log.interview === 'cat' && {
      headline: 'โฆษกส้มงับไมค์กลางรายการ ต้นสังกัดชี้แจงว่าถึงเวลางีบ',
      body: 'เมื่อวานคุณอุ้มแมวส้มออกกล้อง เจ๊ถามเรื่องรายได้สามครั้ง แขกรับเชิญตอบด้วยการหาวสามที เช้านี้หน้าร้านมีปลาทูแขวนอยู่หนึ่งถุง พร้อมจดหมายขอลายอุ้งเท้า',
      image: 'char:orange_cat',
      caption: 'แขกรับเชิญหลังจบรายการ',
      meme: null,
    }),
    ...(log.liveCat === 'sale' && {
      headline: 'หม้อทอดขายออกแล้ว เจ๊คอนเฟิร์ม “คนถามกี่ลิตรเขาซื้อจริง”',
      body: 'กล้องจับหม้อทอดเต็มเฟรมจนปิดยอดได้ ส่วนส้มซ่าหลับอยู่ข้างกล้องจนจบไลฟ์',
      image: 'method:fake_shop',
      caption: 'หม้อทอดใบสุดท้าย',
      meme: null,
    }),
    ...((log.liveCat === 'stay' || log.liveCat === 'lift') && {
      headline:
        log.liveCat === 'stay'
          ? 'รีวิวร้านเจ๊ “แมวน่ารักมากค่ะ ส่วนของที่ขายจำไม่ได้”'
          : 'เจ๊อุ้มแมวออก แฟนคลับออกตาม เหลือคนดูแปดคนเท่าเดิม',
      body:
        log.liveCat === 'stay'
          ? 'ลูกค้าขอให้ไลฟ์เวลาเดิมพรุ่งนี้ เจ๊บอกว่าร้านเปิดสิบโมง ลูกค้าบอก “ถามเวลาน้องตื่นค่ะ”'
          : 'เจ๊ยืนยันว่ารอบหน้ามีหม้อทอดเหมือนเดิม ส่วนแมวต้องถามเจ้าตัวก่อน',
      image: 'char:orange_cat',
      caption: 'ส้มซ่า ดาวประจำไลฟ์',
      meme: null,
    }),
    // เมืองคลองแสง: เรื่องจากการเดินทางเมื่อวานขึ้นพาดหัวแทน
    ...(trip?.headline && {
      headline: trip.headline,
      body: trip.body ?? '',
      image: trip.image ?? 'icon:news',
      caption: trip.caption ?? '',
    }),
  };
}

export function paperReadKey(seed: string, day: number): string {
  return `hts.paper.v1.${seed}.${day}`;
}
export function paperWasRead(seed: string, day: number): boolean {
  try {
    return localStorage.getItem(paperReadKey(seed, day)) === 'read';
  } catch {
    return false;
  }
}
export function markPaperRead(seed: string, day: number): void {
  try {
    localStorage.setItem(paperReadKey(seed, day), 'read');
  } catch {
    /* The paper still opens without storage. */
  }
}
