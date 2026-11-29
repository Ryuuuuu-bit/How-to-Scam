// กระดานเมือง: ตึกของงานรายวัน สถานที่สำคัญ ของประดับฉาก รถในเมือง ตัวหมากเดินตามถนน และนาฬิกาของวัน
// ภาพใช้ชื่อ board--map / board--<id> / walker--<characterId> ถ้ายังไม่มีใช้ภาพสำรองที่วาดด้วยโค้ด
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BOARD_ASPECT,
  boardClock,
  boardDecor,
  boardDistricts,
  boardNodes,
  boardRoads,
  boardRoute,
  boardSpotOf,
  boardSpots,
  boardTraffic,
  clockText,
  jobHours,
  methodBlock,
  type BoardSpot,
  type DecorKind,
  type GameState,
  type Point,
} from '@hts/shared';
import { content } from '@hts/shared/data';
import { ART } from '../assets/art';
import { Art } from './ui';
import { fmt, lt } from '../i18n';
import './soi-board.css';

const spotIcon: Record<string, string> = {
  home: '🏠',
  bank: '🏦',
  market: '🏮',
  police: '🚓',
  park: '🌳',
  bts_north: '🚉',
  bts_south: '🚉',
  army: '🪖',
  server_tower: '🖥️',
  crime_school: '🎓',
  party_hq: '🗳️',
  gov_good: '🏛️',
  gov_bad: '💼',
};
const decorIcon: Record<DecorKind, string> = {
  tree: '🌳',
  pond: '🦆',
  lamp: '🏮',
  boat: '🛶',
  fence: '🚧',
  billboard: '📢',
  stall: '🍢',
  flag: '🚩',
};
const trafficIcon = { tuktuk: '🛺', motorbike: '🛵', train: '🚝', patrol: '🚓' } as const;
const reduceMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** เวลาเดินต่อช่วงถนนบนจอ (มิลลิวินาที) */
const MS_PER_LEG = 420;
/** เวลารถในเมืองวิ่งต่อช่วง */
const MS_TRAFFIC = 1800;

/** รถในเมืองวิ่งวนตามถนน (หยุดนิ่งเมื่อเครื่องตั้งลดการเคลื่อนไหว) */
function Traffic() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (reduceMotion()) return;
    const id = window.setInterval(() => setTick((t) => t + 1), MS_TRAFFIC);
    return () => window.clearInterval(id);
  }, []);
  return (
    <>
      {boardTraffic.map((v, i) => {
        const node = v.loop[(tick + i) % v.loop.length] ?? v.loop[0];
        const p = node ? boardNodes[node] : { x: 50, y: 50 };
        return (
          <span
            key={`${v.kind}-${i}`}
            className={`soi-traffic is-${v.kind}`}
            style={{ left: `${p.x}%`, top: `${p.y}%`, transitionDuration: `${MS_TRAFFIC}ms` }}
            aria-hidden="true"
          >
            {trafficIcon[v.kind]}
          </span>
        );
      })}
    </>
  );
}

export function SoiBoard({
  state,
  portrait,
  selected,
  onPick,
}: {
  state: GameState;
  /** id ภาพหน้าตัวละคร ใช้เมื่อยังไม่มีภาพตัวเดิน */
  portrait: string;
  /** งานที่เลือกอยู่ในหน้าวางแผน */
  selected?: string | null;
  onPick?: (methodId: string) => void;
}) {
  const spots = useMemo(() => boardSpots(content), []);
  const target = boardSpotOf(state);
  const planning = state.phase === 'plan';
  const spotOf = (id: string) => spots.find((s) => s.id === id);
  const start = spotOf(target) ?? spotOf('home');
  const [pos, setPos] = useState<Point>(() => ({ x: start?.x ?? 9, y: start?.y ?? 87 }));
  const [walking, setWalking] = useState(false);
  const [legMs, setLegMs] = useState(0);
  const [info, setInfo] = useState<BoardSpot | null>(null);
  const last = useRef(target);

  // เดินจากจุดเดิมไปจุดใหม่ทีละช่วงถนนเมื่อขั้นของวันเปลี่ยน
  useEffect(() => {
    const from = last.current;
    last.current = target;
    const end = spotOf(target);
    if (!end || from === target) return;
    const route = boardRoute(content, from, target);
    if (reduceMotion() || route.points.length < 2) {
      setPos({ x: end.x, y: end.y });
      return;
    }
    const timers: number[] = [];
    setWalking(true);
    setLegMs(MS_PER_LEG);
    route.points.slice(1).forEach((p, i) => {
      timers.push(window.setTimeout(() => setPos(p), i * MS_PER_LEG));
    });
    timers.push(window.setTimeout(() => setWalking(false), route.points.length * MS_PER_LEG));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [target]);

  const preview = planning && selected ? boardRoute(content, 'home', selected) : null;
  const clock = boardClock(content, state);
  const map = ART['board:map']?.src;
  const walker = ART[`walker:${state.characterId}`]?.src;
  const pickedMethod = selected ? content.methods.find((m) => m.id === selected) : undefined;
  const arrive = preview ? 8 * 60 + preview.minutes : 0;
  const done = pickedMethod ? arrive + jobHours(content, pickedMethod.id) * 60 : 0;
  const money = state.dirtyCash + state.cleanCash;

  return (
    <section
      className={`soi-board ${planning ? 'is-planning' : 'is-compact'}`}
      aria-label="กระดานเมือง"
    >
      <div className="soi-board-top">
        <span className="soi-board-clock" aria-label={`เวลาในเกม ${clockText(clock)}`}>
          🕗 {clockText(clock)}
        </span>
        <span className="soi-board-day">
          วันที่ {state.day}/{state.maxDays}
        </span>
      </div>
      <div
        className="soi-board-map"
        style={{ aspectRatio: BOARD_ASPECT, ...(map ? { backgroundImage: `url(${map})` } : {}) }}
        data-has-map={map ? 'yes' : 'no'}
      >
        <svg
          className="soi-zones"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {boardDistricts.map((d) => (
            <rect
              key={d.id}
              className={`soi-zone is-${d.id} ${map ? 'is-outline' : ''}`}
              x={d.zone.x}
              y={d.zone.y}
              width={d.zone.w}
              height={d.zone.h}
              rx="2.4"
              ry="1.6"
            />
          ))}
        </svg>
        {!map && (
          <svg
            className="soi-streets"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path className="soi-canal" d="M0 99 C 25 96, 40 101, 60 98 S 90 96, 100 99" />
            <rect className="soi-parkland" x="36" y="45" width="28" height="15" rx="3" />
            <rect className="soi-armyland" x="76" y="4" width="22" height="15" rx="1" />
            {boardRoads.map((r) => (
              <line
                key={`${r.a}-${r.b}`}
                className={`soi-street is-${r.kind}`}
                x1={boardNodes[r.a].x}
                y1={boardNodes[r.a].y}
                x2={boardNodes[r.b].x}
                y2={boardNodes[r.b].y}
              />
            ))}
          </svg>
        )}
        {!map &&
          boardDistricts.map((d) => (
            <span
              key={d.id}
              className={`soi-district is-${d.id}`}
              style={{ left: `${d.x}%`, top: `${d.y}%` }}
            >
              {d.label}
            </span>
          ))}
        {!map &&
          boardDecor.map((d, i) => (
            <span
              key={i}
              className={`soi-decor is-${d.kind}`}
              style={{ left: `${d.x}%`, top: `${d.y}%` }}
              aria-hidden="true"
            >
              {decorIcon[d.kind]}
            </span>
          ))}
        <Traffic />
        {preview && preview.points.length > 1 && (
          <svg
            className="soi-route"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <polyline points={preview.points.map((p) => `${p.x},${p.y}`).join(' ')} />
          </svg>
        )}
        {spots.map((s) => {
          const m = s.methodId ? content.methods.find((x) => x.id === s.methodId) : undefined;
          const block = m ? methodBlock(state, content, m) : null;
          const broke = !!m && m.cost > money;
          const art = ART[`board:${s.id}`]?.src;
          const here = target === s.id;
          const picked = selected === s.id;
          const canPick = planning && !!m && block === null && !broke && !!onPick;
          const isLandmark = s.kind === 'landmark';
          return (
            <button
              key={s.id}
              type="button"
              className={`soi-spot is-${s.kind} ${s.big ? 'is-big' : ''} ${block || broke ? 'is-locked' : ''} ${picked ? 'is-picked' : ''} ${here ? 'is-here' : ''}`}
              style={{ left: `${s.x}%`, top: `${s.y}%` }}
              disabled={!canPick && !isLandmark}
              aria-pressed={m ? picked : undefined}
              aria-label={`${s.label}${m ? ` · ${lt(m.name)}` : ''}${block === 'level' ? ' · ยังไม่ปลดล็อก' : block ? ' · วันนี้ทำไม่ได้' : broke ? ' · ทุนไม่พอ' : ''}`}
              onClick={() => {
                if (isLandmark) setInfo(info?.id === s.id ? null : s);
                else if (m) onPick?.(m.id);
              }}
            >
              {art ? (
                <img src={art} alt="" className="soi-spot-art" draggable={false} />
              ) : m ? (
                <Art id={`method:${m.id}`} size={30} className="soi-spot-icon" />
              ) : (
                <span className="soi-spot-emoji" aria-hidden="true">
                  {spotIcon[s.id] ?? '🏢'}
                </span>
              )}
              <span className="soi-spot-label">{s.label}</span>
              {block === 'level' && (
                <span className="soi-spot-lock" aria-hidden="true">
                  🔒
                </span>
              )}
            </button>
          );
        })}
        <span
          className={`soi-walker ${walking ? 'is-walking' : ''}`}
          style={{ left: `${pos.x}%`, top: `${pos.y}%`, transitionDuration: `${legMs}ms` }}
          aria-hidden="true"
        >
          {walker ? <img src={walker} alt="" draggable={false} /> : <Art id={portrait} size={36} />}
        </span>
      </div>
      {info ? (
        <p className="soi-board-info" role="status">
          <b>
            {spotIcon[info.id] ?? '🏢'} {info.label}
          </b>{' '}
          {info.info} <span className="soi-board-soon">· เปิดให้ใช้ในอัปเดตเวลาเมือง</span>
        </p>
      ) : (
        planning && (
          <p className="soi-board-hint" role="status">
            {pickedMethod && preview
              ? `${lt(pickedMethod.name)} · ${preview.bts ? 'นั่งรถไฟฟ้า' : 'เดิน'} ${preview.minutes} นาที ถึง ${clockText(arrive)} · ทำงาน ${jobHours(content, pickedMethod.id)} ชม. เลิก ${clockText(done)} · ทุน ฿${fmt(pickedMethod.cost)}`
              : 'แตะตึกเพื่อเลือกงานวันนี้ แตะสถานที่สำคัญเพื่อดูว่าใช้ทำอะไร'}
          </p>
        )
      )}
    </section>
  );
}
