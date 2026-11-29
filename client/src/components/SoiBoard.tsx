// กระดานซอย: ตึกของงานรายวัน ตัวหมากเดินตามถนนระหว่างขั้นของวัน และนาฬิกาของวัน
// ภาพจาก GPT ใช้ชื่อ board--map / board--<id> / walker--<characterId> ถ้ายังไม่มีใช้ภาพสำรอง
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  boardClock,
  boardDistricts,
  boardNodes,
  boardRoads,
  boardRoute,
  boardSpotOf,
  boardSpots,
  clockText,
  jobHours,
  methodBlock,
  type GameState,
  type Point,
} from '@hts/shared';
import { content } from '@hts/shared/data';
import { ART } from '../assets/art';
import { Art } from './ui';
import { fmt, lt } from '../i18n';
import './soi-board.css';

const fixedIcon: Record<string, string> = { home: '🏠', bank: '🏦', market: '🏮', police: '🚓' };
const reduceMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** เวลาเดินต่อช่วงถนนบนจอ (มิลลิวินาที) */
const MS_PER_LEG = 420;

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
  const [pos, setPos] = useState<Point>(() => ({ x: start?.x ?? 14, y: start?.y ?? 91 }));
  const [walking, setWalking] = useState(false);
  const [legMs, setLegMs] = useState(0);
  const last = useRef(target);

  // เดินจากจุดเดิมไปจุดใหม่ทีละช่วงถนนเมื่อขั้นของวันเปลี่ยน
  useEffect(() => {
    const from = last.current;
    last.current = target;
    const end = spotOf(target);
    if (!end) return;
    if (from === target) return;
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

  return (
    <section
      className={`soi-board ${planning ? 'is-planning' : 'is-compact'}`}
      aria-label="กระดานซอย"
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
        style={map ? { backgroundImage: `url(${map})` } : undefined}
        data-has-map={map ? 'yes' : 'no'}
      >
        {!map && (
          <svg
            className="soi-streets"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path className="soi-canal" d="M0 99 C 25 96, 40 101, 60 98 S 90 96, 100 99" />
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
            <span key={d.id} className="soi-district" style={{ left: `${d.x}%`, top: `${d.y}%` }}>
              {d.label}
            </span>
          ))}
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
          const art = ART[`board:${s.id}`]?.src;
          const here = target === s.id;
          const picked = selected === s.id;
          const broke = !!m && m.cost > state.dirtyCash + state.cleanCash;
          const canPick = planning && !!m && block === null && !broke && !!onPick;
          const name = m ? lt(m.name) : s.label;
          return (
            <button
              key={s.id}
              type="button"
              className={`soi-spot ${m ? 'is-job' : 'is-fixed'} ${block || broke ? 'is-locked' : ''} ${picked ? 'is-picked' : ''} ${here ? 'is-here' : ''}`}
              style={{ left: `${s.x}%`, top: `${s.y}%` }}
              disabled={!canPick}
              aria-pressed={m ? picked : undefined}
              aria-label={`${s.label}${m ? ` · ${name}` : ''}${block === 'level' ? ' · ยังไม่ปลดล็อก' : block ? ' · วันนี้ทำไม่ได้' : broke ? ' · ทุนไม่พอ' : ''}`}
              onClick={() => m && onPick?.(m.id)}
            >
              {art ? (
                <img src={art} alt="" className="soi-spot-art" draggable={false} />
              ) : m ? (
                <Art id={`method:${m.id}`} size={34} className="soi-spot-icon" />
              ) : (
                <span className="soi-spot-emoji" aria-hidden="true">
                  {fixedIcon[s.id] ?? '🏚️'}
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
      {planning && (
        <p className="soi-board-hint" role="status">
          {pickedMethod && preview
            ? `${lt(pickedMethod.name)} · เดิน ${preview.minutes} นาที ถึง ${clockText(arrive)} · ทำงาน ${jobHours(content, pickedMethod.id)} ชม. เลิก ${clockText(done)} · ทุน ฿${fmt(pickedMethod.cost)}`
            : 'แตะตึกเพื่อเลือกงานวันนี้ ตัวหมากจะเดินไปทำงาน ธนาคาร ตลาด แล้วกลับบ้าน'}
        </p>
      )}
    </section>
  );
}
