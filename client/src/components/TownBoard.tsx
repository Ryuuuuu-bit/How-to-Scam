// เมืองคลองแสง (กติกา town1): เปิดด้วยภาพรวมทั้งเมือง แตะหมุดหรือย่านเพื่อซูมเข้า ปุ่มกลับมาที่ตัวละคร
// แผงเดียวบอกเวลาเดิน เวลาถึง เวลาปิด และงาน/กิจกรรมที่ยังทำทัน แตะครั้งเดียวไปและเริ่มได้เลย
// ภาพใช้ชื่อ town--map / town--<place> / act--<id> / misc--patrol / walker--<characterId> ถ้าไม่มีใช้ภาพวาดด้วยโค้ด
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  DAY_END,
  TOWN_ASPECT,
  actBlock,
  actCost,
  actOf,
  clockLabel,
  methodBlock,
  methodLevel,
  originStage,
  patrolNodes,
  placeOf,
  placeOfJob,
  soiBlocker,
  town,
  townActs,
  townJobMinutes,
  townNodes,
  townPlaces,
  townRoads,
  townRoute,
  townZones,
  type Action,
  type GameState,
  type TownActId,
  type TownPlaceId,
} from '@hts/shared';
import { content } from '@hts/shared/data';
import { ART } from '../assets/art';
import { planEstimate } from '../game/plannerPreview';
import { fmt, lt } from '../i18n';
import { Art, Button } from './ui';
import './town.css';

export const placeIcon: Record<TownPlaceId, string> = {
  home: '🏠',
  park: '🌳',
  army: '🪖',
  police: '🚓',
  bts: '🚉',
  civic: '🏛️',
  market: '🏮',
  school: '🎓',
  server: '🖥️',
};

const actIcon: Record<TownActId, string> = {
  nap: '😴',
  stroll: '🦆',
  tipoff: '📞',
  permit: '📄',
  bribe: '💼',
  campaign: '🗳️',
  connection: '🪖',
  study: '📚',
  rent: '🖥️',
  wash: '🪙',
  shop: '🏮',
};

/** ชื่อจุดที่ใช้ในประโยค "ถึง… 19:50 · ปิด 20:00" */
const actWhere: Partial<Record<TownActId, string>> = { wash: 'ร้านทอง', shop: 'ตลาดมืด' };

function TownIcon({ id, emoji, size }: { id: string; emoji: string; size: number }) {
  const src = ART[id]?.src;
  return src ? (
    <img src={src} alt="" width={size} height={size} className="town-icon-img" draggable={false} />
  ) : (
    <>{emoji}</>
  );
}

const MS_PER_LEG = 380;
/** ซูมเข้าย่านกี่เท่า */
const ZOOM = 2.2;
const reduceMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const money = (s: GameState) => s.dirtyCash + s.cleanCash;
const left = (clock: number) => {
  const m = Math.max(0, DAY_END - clock);
  return `${Math.floor(m / 60)} ชม.${m % 60 ? ` ${m % 60} นาที` : ''}`;
};
const allDay = (open: [number, number]) => open[0] === 0 && open[1] === DAY_END;
const isOpen = (open: [number, number], at: number) => at >= open[0] && at < open[1];

export function jobDoneToday(s: GameState): boolean {
  return s.history.at(-1)?.day === s.day;
}

/** เลื่อนภาพให้จุด f (%) อยู่กลางจอ แต่ไม่ให้เห็นขอบเกินภาพ */
const shift = (f: number, z: number) => Math.min(0, Math.max(100 - 100 * z, 50 - f * z));

export function TownBoard({
  state,
  dispatch,
  portrait,
  place,
  onPlace,
  onPlan,
}: {
  state: GameState;
  dispatch: (a: Action) => void;
  portrait: string;
  /** สถานที่ที่แตะดูอยู่ (null = ที่ที่ยืนอยู่) */
  place: TownPlaceId | null;
  onPlace: (p: TownPlaceId | null) => void;
  /** เปิดงานนี้ในหน้าวางแผนด้านล่าง (ซื้อของเสริม งานด่วน) */
  onPlan?: (methodId: string) => void;
}) {
  const t = state.town;
  const at = t?.at ?? 'home';
  const here = placeOf(at);
  const [pos, setPos] = useState({ x: here.x, y: here.y });
  const [walking, setWalking] = useState(false);
  const [focus, setFocus] = useState<{ x: number; y: number } | null>(null);
  const last = useRef<{ at: TownPlaceId; day: number }>({ at, day: state.day });

  // เดินตามถนนทีละช่วงเมื่อย้ายที่ ถ้าซูมอยู่ให้กล้องตามไปที่ปลายทาง
  useEffect(() => {
    const prev = last.current;
    last.current = { at, day: state.day };
    const end = placeOf(at);
    if (prev.at !== at) setFocus((f) => (f ? { x: end.x, y: end.y } : f));
    if (!t || prev.at === at || prev.day !== state.day) {
      setPos({ x: end.x, y: end.y });
      return;
    }
    const route = townRoute({ ...state, town: { ...t, at: prev.at } }, at);
    const points = route?.points ?? [];
    if (reduceMotion() || points.length < 2) {
      setPos({ x: end.x, y: end.y });
      return;
    }
    const timers: number[] = [];
    setWalking(true);
    points
      .slice(1)
      .forEach((p, i) => timers.push(window.setTimeout(() => setPos(p), i * MS_PER_LEG)));
    timers.push(window.setTimeout(() => setWalking(false), points.length * MS_PER_LEG));
    return () => timers.forEach((x) => window.clearTimeout(x));
  }, [at, state.day]);

  if (!t) return null;
  const map = ART['town:map']?.src;
  const walker = ART[`walker:${state.characterId}`]?.src;
  const patrol = patrolNodes(state.day);
  const z = focus ? ZOOM : 1;
  const layer: CSSProperties = {
    transform: focus
      ? `translate(${shift(focus.x, z)}%, ${shift(focus.y, z)}%) scale(${z})`
      : 'none',
    ['--z' as string]: z,
  };
  const sel = place ?? at;
  const route = sel !== at ? townRoute(state, sel) : null;

  const pick = (p: TownPlaceId) => {
    const pl = placeOf(p);
    onPlace(p === place ? null : p);
    setFocus({ x: pl.x, y: pl.y });
  };

  return (
    <section className="town-board" aria-label="เมืองคลองแสง">
      <div className="town-top">
        <span className="town-clock" aria-label={`เวลาในเกม ${clockLabel(t.clock)}`}>
          🕗 {clockLabel(t.clock)}
        </span>
        <span className="town-left">เหลือ {left(t.clock)}</span>
        <span className="town-day">
          วันที่ {state.day}/{state.maxDays}
        </span>
      </div>
      <div className="town-view" style={{ aspectRatio: TOWN_ASPECT }}>
        <div
          className={`town-map ${focus ? 'is-zoomed' : 'is-overview'}`}
          style={{ ...layer, ...(map ? { backgroundImage: `url(${map})` } : {}) }}
          data-has-map={map ? 'yes' : 'no'}
        >
          <svg
            className="town-layer"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {!map && <rect className="town-ground" x="0" y="0" width="100" height="100" />}
            {townZones.map((zn) => (
              <polygon
                key={zn.id}
                className={`town-zone ${map ? 'is-outline' : ''}`}
                style={{ ['--zone' as string]: zn.color }}
                points={zn.points.map(([x, y]) => `${x},${y}`).join(' ')}
                onClick={() => {
                  // แตะย่านในภาพรวม = ซูมเข้าย่านนั้น
                  if (focus) return;
                  const cx = zn.points.reduce((n, p) => n + p[0], 0) / zn.points.length;
                  const cy = zn.points.reduce((n, p) => n + p[1], 0) / zn.points.length;
                  setFocus({ x: cx, y: cy });
                }}
              />
            ))}
            {!map &&
              townRoads.map(([a, b]) => (
                <line
                  key={`${a}-${b}`}
                  className="town-road"
                  x1={townNodes[a].x}
                  y1={townNodes[a].y}
                  x2={townNodes[b].x}
                  y2={townNodes[b].y}
                />
              ))}
            {!map &&
              townRoads.map(([a, b]) => (
                <line
                  key={`c-${a}-${b}`}
                  className="town-road-line"
                  x1={townNodes[a].x}
                  y1={townNodes[a].y}
                  x2={townNodes[b].x}
                  y2={townNodes[b].y}
                />
              ))}
            {route && route.points.length > 1 && (
              <polyline
                className="town-route"
                points={route.points.map((p) => `${p.x},${p.y}`).join(' ')}
              />
            )}
          </svg>
          {patrol.map((n) => (
            <span
              key={n}
              className="town-patrol"
              style={{ left: `${townNodes[n].x}%`, top: `${townNodes[n].y}%` }}
              title="ด่านตำรวจวันนี้"
              aria-hidden="true"
            >
              <TownIcon id="misc:patrol" emoji="🚓" size={22} />
            </span>
          ))}
          {townPlaces.map((p) => {
            const open = isOpen(p.open, t.clock);
            return (
              <button
                key={p.id}
                type="button"
                className={`town-pin ${p.id === at ? 'is-here' : ''} ${p.id === place ? 'is-picked' : ''} ${open ? '' : 'is-closed'}`}
                style={{ left: `${p.x}%`, top: `${p.y}%` }}
                aria-pressed={p.id === place}
                aria-label={`${p.label}${p.id === at ? ' · คุณอยู่ที่นี่' : ''}${open ? '' : ' · ปิดอยู่'}`}
                onClick={() => pick(p.id)}
              >
                <span className="town-pin-icon" aria-hidden="true">
                  <TownIcon id={`town:${p.id}`} emoji={placeIcon[p.id]} size={26} />
                </span>
                <span className="town-pin-label">{p.label}</span>
              </button>
            );
          })}
          <span
            className={`town-walker ${walking ? 'is-walking' : ''} ${walker ? 'has-art' : ''}`}
            style={{ left: `${pos.x}%`, top: `${pos.y}%`, transitionDuration: `${MS_PER_LEG}ms` }}
            aria-hidden="true"
          >
            {walker ? (
              <img src={walker} alt="" draggable={false} />
            ) : (
              <Art id={portrait} size={34} />
            )}
          </span>
        </div>
        <div className="town-view-tools">
          {focus && (
            <button type="button" onClick={() => setFocus(null)}>
              🗺️ ทั้งเมือง
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setFocus({ x: pos.x, y: pos.y });
              onPlace(null);
            }}
          >
            📍 ตัวละคร
          </button>
        </div>
      </div>
      <p className="town-view-hint">
        {focus
          ? 'แตะหมุดเพื่อดูว่าไปทำอะไรได้ · 🗺️ ทั้งเมือง เพื่อดูภาพรวม'
          : 'ภาพรวม 9 จุด · แตะหมุดหรือย่านเพื่อซูมเข้า'}
      </p>

      <PlacePanel state={state} dispatch={dispatch} sel={sel} onPlace={onPlace} onPlan={onPlan} />
    </section>
  );
}

interface Row {
  key: string;
  icon: ReactNode;
  title: string;
  info: string;
  timing: string;
  block: string | null;
  label: string;
  run: () => void;
  extra?: { label: string; run: () => void };
}

/** แผงเดียวของสถานที่: เวลาเดิน เวลาถึง เวลาปิด งานและกิจกรรมที่ยังทำทัน แตะครั้งเดียวไปแล้วเริ่มเลย */
function PlacePanel({
  state,
  dispatch,
  sel,
  onPlace,
  onPlan,
}: {
  state: GameState;
  dispatch: (a: Action) => void;
  sel: TownPlaceId;
  onPlace: (p: TownPlaceId | null) => void;
  onPlan?: (methodId: string) => void;
}) {
  const t = state.town;
  if (!t) return null;
  const p = placeOf(sel);
  const isHere = sel === t.at;
  const route = isHere ? null : townRoute(state, sel);
  const detour = route?.patrol ? townRoute(state, sel, true) : null;
  const reachable =
    isHere || (!!route && t.clock + route.minutes <= DAY_END && money(state) >= route.fare);
  const arrive = isHere ? t.clock : t.clock + (route?.minutes ?? 0);
  const fare = route?.fare ?? 0;
  // สถานะตอนไปถึง (ใช้ตรวจว่าทำทันไหม)
  const there: GameState = isHere
    ? state
    : {
        ...state,
        dirtyCash: Math.max(0, state.dirtyCash - fare),
        cleanCash: state.cleanCash - Math.max(0, fare - state.dirtyCash),
        town: { ...t, at: sel, clock: arrive },
      };
  const done = jobDoneToday(state);
  const waiting = originStage(state)
    ? 'อ่านข้อความด้านล่างก่อน'
    : soiBlocker(state)
      ? 'ตอบเรื่องในซอยด้านล่างก่อน'
      : state.favorDay !== undefined && state.day >= state.favorDay
        ? 'คืนบุญคุณเจ๊ที่ตลาดก่อน'
        : null;
  const go = (then: Action[]) => {
    if (!isHere) dispatch({ t: 'go', place: sel });
    for (const a of then) dispatch(a);
    onPlace(null);
  };
  const closeText = (open: [number, number]) =>
    allDay(open) || open[1] >= DAY_END ? '' : ` · ปิด ${clockLabel(open[1])}`;

  const rows: Row[] = [];
  if (!done)
    for (const id of p.jobs) {
      const m = content.methods.find((x) => x.id === id);
      if (!m) continue;
      const minutes = townJobMinutes(state, content, m.id);
      const lock = methodBlock(state, content, m);
      const est = planEstimate(state, m, {});
      const block = !reachable
        ? 'ไปไม่ทันวันนี้'
        : waiting
          ? waiting
          : lock === 'level'
            ? `ปลดล็อกที่อาชญากรรม Lv.${methodLevel(state, content, m)}`
            : lock
              ? 'วันนี้ทำงานนี้ไม่ได้'
              : money(there) < m.cost
                ? 'ทุนไม่พอ'
                : !isOpen(p.open, arrive)
                  ? arrive < p.open[0]
                    ? `เปิด ${clockLabel(p.open[0])}`
                    : 'ปิดก่อนไปถึง'
                  : arrive + minutes > DAY_END
                    ? 'เลิกงานไม่ทันเที่ยงคืน'
                    : null;
      rows.push({
        key: m.id,
        icon: <Art id={`method:${m.id}`} size={30} />,
        title: lt(m.name),
        info: `ทุน ฿${fmt(m.cost)} · ${m.cleanIncome ? 'เงินสะอาด' : 'ได้'} ฿${fmt(est.income[0])}–${fmt(est.income[1])} · Heat ${est.heat[1] === 0 ? '0' : `+${est.heat.join('–')}`}`,
        timing: `ถึง ${clockLabel(arrive)} · ทำ ${minutes / 60} ชม. · เลิก ${clockLabel(arrive + minutes)}${closeText(p.open)}`,
        block,
        label: isHere ? 'เริ่มงาน' : `ไปแล้วเริ่มงาน`,
        run: () => go([{ t: 'choosePlan', methodId: m.id }, { t: 'confirmInvest' }]),
        ...(onPlan &&
          !block && { extra: { label: 'ซื้อของเสริม / งานด่วน', run: () => onPlan(m.id) } }),
      });
    }
  for (const a of townActs.filter((x) => x.place === sel)) {
    const open = a.open ?? p.open;
    const cost = actCost(there, a.id);
    const raw = reachable ? actBlock(there, a.id) : 'ไปไม่ทันวันนี้';
    const block =
      raw === 'ปิดอยู่' ? (arrive < open[0] ? `เปิด ${clockLabel(open[0])}` : 'ปิดก่อนไปถึง') : raw;
    rows.push({
      key: a.id,
      icon: <TownIcon id={`act:${a.id}`} emoji={actIcon[a.id]} size={26} />,
      title: a.label,
      info: `${a.minutes >= 60 ? `${a.minutes / 60} ชม.` : `${a.minutes} นาที`}${cost ? ` · ฿${fmt(cost)}` : ''} · ${a.effect}`,
      timing: `ถึง${actWhere[a.id] ?? p.label} ${clockLabel(arrive)}${closeText(open)}`,
      block,
      label: isHere ? a.label : `ไปแล้ว${a.label}`,
      run: () => go([{ t: 'townAct', act: a.id }]),
    });
  }
  // ที่ทำได้ขึ้นก่อน
  rows.sort((x, y) => Number(x.block !== null) - Number(y.block !== null));

  return (
    <div className="town-panel">
      <div className="town-panel-head">
        <span className="town-panel-icon" aria-hidden="true">
          <TownIcon id={`town:${p.id}`} emoji={placeIcon[p.id]} size={34} />
        </span>
        <div className="min-w-0 flex-1">
          <b>{p.label}</b>
          <small>
            {isHere ? 'คุณอยู่ที่นี่' : 'แตะดูอยู่'} ·{' '}
            {allDay(p.open)
              ? 'เปิด 24 ชม.'
              : `เปิด ${clockLabel(p.open[0])}–${p.open[1] >= DAY_END ? 'เที่ยงคืน' : clockLabel(p.open[1])}`}
            {!allDay(p.open) && (isOpen(p.open, t.clock) ? ' · เปิดอยู่' : ' · ปิดอยู่ตอนนี้')}
          </small>
        </div>
        {!isHere && (
          <button
            type="button"
            className="town-panel-close"
            onClick={() => onPlace(null)}
            aria-label="กลับไปดูที่ที่ยืนอยู่"
          >
            ✕
          </button>
        )}
      </div>

      {route && (
        <div className="town-go">
          <p>
            {route.bts ? '🚉 นั่งรถไฟฟ้า' : '🚶 เดิน'} {route.minutes} นาที · ถึง{p.label}{' '}
            {clockLabel(arrive)}
            {route.fare ? ` · ค่ารถ ฿${route.fare}` : ''}
            {route.patrol && (
              <span className="town-warn">
                {' '}
                · 🚓 ผ่านด่านตำรวจ
                {state.heat >= town.patrolHeat && !t.spotted ? ` Heat +${town.patrolGain}` : ''}
              </span>
            )}
          </p>
          <div className="town-go-buttons">
            <Button tone="paper" disabled={!reachable} onClick={() => go([])}>
              ไปเฉย ๆ
            </Button>
            {detour && detour.minutes !== route.minutes && (
              <Button
                tone="paper"
                disabled={t.clock + detour.minutes > DAY_END}
                onClick={() => {
                  dispatch({ t: 'go', place: sel, detour: true });
                  onPlace(null);
                }}
              >
                อ้อมด่าน {detour.minutes} นาที · ถึง {clockLabel(t.clock + detour.minutes)}
              </Button>
            )}
          </div>
        </div>
      )}

      <p className="town-blurb">{p.blurb}</p>
      {done && p.jobs.length > 0 && <p className="town-note">วันนี้ทำงานไปแล้ว งานที่นี่ทำได้อีกทีพรุ่งนี้</p>}

      {rows.length > 0 && (
        <ul className="town-rows">
          {rows.map((r) => (
            <li key={r.key} className={`town-row ${r.block ? 'is-blocked' : ''}`}>
              <span className="town-row-icon" aria-hidden="true">
                {r.icon}
              </span>
              <div className="town-row-text">
                <b>{r.title}</b>
                <small>{r.info}</small>
                <small className="town-row-time">{r.timing}</small>
                {r.block && <em>{r.block}</em>}
              </div>
              <div className="town-row-actions">
                <button
                  type="button"
                  className="town-row-go"
                  disabled={r.block !== null}
                  onClick={r.run}
                >
                  {r.label}
                </button>
                {r.extra && (
                  <button type="button" className="town-row-extra" onClick={r.extra.run}>
                    {r.extra.label}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <TownStatus state={state} />

      <div className="town-sleep">
        {t.at === 'home' ? (
          <Button tone="mint" block onClick={() => dispatch({ t: 'sleep' })}>
            🛏️ นอน จบวันที่ {state.day}
            {!done ? ' (ไม่ได้ทำงาน = วันพัก Heat ลด)' : ''}
          </Button>
        ) : (
          <>
            {sel !== 'home' && (
              <Button tone="paper" block onClick={() => onPlace('home')}>
                🏠 ดูทางกลับบ้าน
              </Button>
            )}
            <button type="button" className="town-rough" onClick={() => dispatch({ t: 'sleep' })}>
              นอนข้างทางตรงนี้ (พรุ่งนี้เริ่ม 10:00 · Heat +{town.roughHeat})
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/** ของติดตัวในเมือง: ฝีมือ เว็บพนัน ที่นั่งการเมือง ซองที่ติดสาย */
function TownStatus({ state }: { state: GameState }) {
  const t = state.town;
  if (!t) return null;
  const bits: string[] = [];
  if (t.skill) bits.push(`🎓 ฝีมือ ${t.skill}/${town.maxSkill} (รายได้ +${t.skill * town.studyPct}%)`);
  if (t.serverUntil !== undefined && t.serverUntil >= state.day)
    bits.push(`🖥️ เว็บพนันเปิดถึงวันที่ ${t.serverUntil}`);
  if (t.seat) bits.push('🗳️ นั่งเก้าอี้ผู้แทน');
  if (t.ties)
    bits.push(
      `💼 ติดสายข้าราชการ ${t.ties} ซอง (เสี่ยงโดนสอบ ${Math.min(100, t.ties * town.tiePct)}% ต่อคืน)`,
    );
  if (t.permit) bits.push('📄 มีใบอนุญาตวันนี้');
  if (bits.length === 0) return null;
  return <p className="town-status">{bits.join(' · ')}</p>;
}

/** บอกว่างานนี้ต้องไปทำที่ไหน (ใช้ในหน้าวางแผน) */
export function jobPlace(methodId: string) {
  return placeOfJob(methodId);
}

/** ชื่อกิจกรรม (ใช้ในข้อความอื่น) */
export const actLabel = (id: TownActId) => actOf(id).label;
