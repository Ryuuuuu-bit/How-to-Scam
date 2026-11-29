// เมืองคลองแสง (กติกา town1): แผนที่เมือง หมุด 9 สถานที่ ตัวเดินตามถนน และแผงกิจกรรมของที่ที่ยืนอยู่
// ภาพพื้นเมืองใช้ชื่อ town--map ถ้ายังไม่มีวาดโซน ถนน และหมุดด้วยโค้ด
import { useEffect, useRef, useState } from 'react';
import {
  DAY_END,
  TOWN_ASPECT,
  actBlock,
  actCost,
  clockLabel,
  patrolNodes,
  placeOf,
  placeOfJob,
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
  type TownPlaceId,
} from '@hts/shared';
import { content } from '@hts/shared/data';
import { ART } from '../assets/art';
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

/** ไอคอนของเมือง: ใช้ภาพ place--<id> / act--<id> / misc--patrol ถ้ามี ไม่งั้นใช้อีโมจิ */
const actIcon: Record<string, string> = {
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
function TownIcon({ id, emoji, size }: { id: string; emoji: string; size: number }) {
  const src = ART[id]?.src;
  return src ? (
    <img src={src} alt="" width={size} height={size} className="town-icon-img" draggable={false} />
  ) : (
    <>{emoji}</>
  );
}

const MS_PER_LEG = 380;
const reduceMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const money = (s: GameState) => s.dirtyCash + s.cleanCash;
const left = (clock: number) => {
  const m = Math.max(0, DAY_END - clock);
  return `${Math.floor(m / 60)} ชม.${m % 60 ? ` ${m % 60} นาที` : ''}`;
};
const hours = (open: [number, number]) =>
  open[0] === 0 && open[1] === DAY_END
    ? 'เปิด 24 ชม.'
    : `เปิด ${clockLabel(open[0])}–${clockLabel(open[1])}`;

export function jobDoneToday(s: GameState): boolean {
  return s.history.at(-1)?.day === s.day;
}

export function TownBoard({
  state,
  dispatch,
  portrait,
  place,
  onPlace,
}: {
  state: GameState;
  dispatch: (a: Action) => void;
  portrait: string;
  /** สถานที่ที่แตะดูอยู่ */
  place: TownPlaceId | null;
  onPlace: (p: TownPlaceId | null) => void;
}) {
  const t = state.town;
  const at = t?.at ?? 'home';
  const here = placeOf(at);
  const [pos, setPos] = useState({ x: here.x, y: here.y });
  const [walking, setWalking] = useState(false);
  const last = useRef<{ at: TownPlaceId; day: number }>({ at, day: state.day });
  const scroller = useRef<HTMLDivElement>(null);

  // เดินตามถนนทีละช่วงเมื่อย้ายที่
  useEffect(() => {
    const prev = last.current;
    last.current = { at, day: state.day };
    const end = placeOf(at);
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

  // เลื่อนแผนที่ให้เห็นตัวเดินบนจอแคบ
  useEffect(() => {
    const el = scroller.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    el.scrollTo({
      left: (pos.x / 100) * el.scrollWidth - el.clientWidth / 2,
      behavior: reduceMotion() ? 'auto' : 'smooth',
    });
  }, [pos.x]);

  if (!t) return null;
  const map = ART['town:map']?.src;
  const walker = ART[`walker:${state.characterId}`]?.src;
  const target = place && place !== at ? placeOf(place) : null;
  const route = target ? townRoute(state, target.id) : null;
  const detour = target && route?.patrol ? townRoute(state, target.id, true) : null;
  const patrol = patrolNodes(state.day);
  const show = target ?? here;
  const done = jobDoneToday(state);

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
      <div className="town-scroll" ref={scroller}>
        <div
          className="town-map"
          style={{ aspectRatio: TOWN_ASPECT, ...(map ? { backgroundImage: `url(${map})` } : {}) }}
          data-has-map={map ? 'yes' : 'no'}
        >
          <svg
            className="town-layer"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {!map && <rect className="town-ground" x="0" y="0" width="100" height="100" />}
            {townZones.map((z) => (
              <polygon
                key={z.id}
                className={`town-zone ${map ? 'is-outline' : ''}`}
                style={{ ['--zone' as string]: z.color }}
                points={z.points.map(([x, y]) => `${x},${y}`).join(' ')}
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
          {!map &&
            townZones.map((z) => {
              const cx = z.points.reduce((n, p) => n + p[0], 0) / z.points.length;
              const cy = Math.min(...z.points.map((p) => p[1]));
              return (
                <span
                  key={z.id}
                  className="town-zone-tag"
                  style={{ left: `${cx}%`, top: `${cy + 2}%`, ['--zone' as string]: z.color }}
                >
                  {z.label}
                </span>
              );
            })}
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
            const open = t.clock >= p.open[0] && t.clock < p.open[1];
            return (
              <button
                key={p.id}
                type="button"
                className={`town-pin ${p.id === at ? 'is-here' : ''} ${p.id === place ? 'is-picked' : ''} ${open ? '' : 'is-closed'}`}
                style={{ left: `${p.x}%`, top: `${p.y}%` }}
                aria-pressed={p.id === place}
                aria-label={`${p.label}${p.id === at ? ' · คุณอยู่ที่นี่' : ''}${open ? '' : ' · ปิดอยู่'}`}
                onClick={() => onPlace(p.id === place ? null : p.id)}
              >
                <span className="town-pin-icon" aria-hidden="true">
                  <TownIcon id={`place:${p.id}`} emoji={placeIcon[p.id]} size={30} />
                </span>
                <span className="town-pin-label">{p.label}</span>
              </button>
            );
          })}
          <span
            className={`town-walker ${walking ? 'is-walking' : ''}`}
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
      </div>

      <div className="town-panel">
        <div className="town-panel-head">
          <span className="town-panel-icon" aria-hidden="true">
            <TownIcon id={`place:${show.id}`} emoji={placeIcon[show.id]} size={34} />
          </span>
          <div className="min-w-0 flex-1">
            <b>{show.label}</b>
            <small>
              {show.id === at ? 'คุณอยู่ที่นี่' : 'แตะดูอยู่'} · {hours(show.open)}
            </small>
          </div>
        </div>
        <p className="town-blurb">{show.blurb}</p>
        {show.jobs.length > 0 && (
          <p className="town-jobs">
            งานที่นี่:{' '}
            {show.jobs
              .map((id) => content.methods.find((m) => m.id === id))
              .filter((m) => !!m)
              .map((m) => `${lt(m.name)} (${townJobMinutes(state, content, m.id) / 60} ชม.)`)
              .join(' · ')}
            {show.id === at && !done ? ' — เลือกในรายการงานด้านล่าง' : ''}
          </p>
        )}

        {target && route && (
          <div className="town-go">
            <p>
              {route.bts ? '🚉 นั่งรถไฟฟ้า' : '🚶 เดิน'} {route.minutes} นาที · ถึง{' '}
              {clockLabel(t.clock + route.minutes)}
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
              <Button
                tone="sun"
                disabled={t.clock + route.minutes > 1440 || money(state) < route.fare}
                onClick={() => {
                  dispatch({ t: 'go', place: target.id });
                  onPlace(null);
                }}
              >
                ไป{target.label}
              </Button>
              {detour && detour.minutes !== route.minutes && (
                <Button
                  tone="paper"
                  disabled={t.clock + detour.minutes > 1440}
                  onClick={() => {
                    dispatch({ t: 'go', place: target.id, detour: true });
                    onPlace(null);
                  }}
                >
                  อ้อมด่าน {detour.minutes} นาที
                </Button>
              )}
            </div>
          </div>
        )}

        {!target && (
          <ul className="town-acts">
            {townActs
              .filter((a) => a.place === at)
              .map((a) => {
                const block = actBlock(state, a.id);
                const cost = actCost(state, a.id);
                return (
                  <li key={a.id}>
                    <button
                      type="button"
                      className="town-act"
                      disabled={block !== null}
                      onClick={() => dispatch({ t: 'townAct', act: a.id })}
                    >
                      <b>
                        <span className="town-act-icon" aria-hidden="true">
                          <TownIcon id={`act:${a.id}`} emoji={actIcon[a.id] ?? '•'} size={22} />
                        </span>{' '}
                        {a.label}
                      </b>
                      <small>
                        {a.minutes >= 60 ? `${a.minutes / 60} ชม.` : `${a.minutes} นาที`}
                        {cost ? ` · ฿${fmt(cost)}` : ''} · {a.effect}
                      </small>
                      {block && <em>{block}</em>}
                    </button>
                  </li>
                );
              })}
          </ul>
        )}

        <TownStatus state={state} />

        <div className="town-sleep">
          {at === 'home' ? (
            <Button tone="mint" block onClick={() => dispatch({ t: 'sleep' })}>
              🛏️ นอน จบวันที่ {state.day}
              {!done ? ' (วันนี้ไม่ได้ทำงาน = วันพัก Heat ลด)' : ''}
            </Button>
          ) : (
            <>
              {!target && (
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
    </section>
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
