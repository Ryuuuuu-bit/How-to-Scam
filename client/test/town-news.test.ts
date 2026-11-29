import { describe, expect, it } from 'vitest';
import type { TripLog } from '@hts/shared';
import { tripStory } from '../src/game/newspaper';

const base: TripLog = {
  path: ['home', 'server', 'market', 'home'],
  walked: 190,
  detours: 0,
  detourExtra: 0,
  bts: 0,
  notes: [],
  end: 21 * 60,
  sleptAt: 'home',
  spotted: false,
  night: [],
};

describe('next-morning paper tells the trip', () => {
  it('a detour that missed the gold shop becomes the headline', () => {
    const s = tripStory({
      ...base,
      detours: 1,
      detourExtra: 25,
      marketAt: 20 * 60 + 10,
      missedWash: { dirty: 12_500, reason: 'detour' },
    });
    expect(s.headline).toContain('อ้อมด่าน');
    expect(s.headline).toContain('12,500');
    expect(s.body).toContain('20:10');
    expect(s.body).toContain('25 นาที');
    expect(s.lines[0]).toContain('บ้านเช่า → อาคารเช่าเซิร์ฟเวอร์ → ตลาดริมคลอง → บ้านเช่า');
  });

  it('arriving late without a detour says the shop had closed', () => {
    const s = tripStory({
      ...base,
      marketAt: 20 * 60 + 5,
      missedWash: { dirty: 3_000, reason: 'late' },
    });
    expect(s.headline).toContain('ร้านทองปิดก่อนไปถึง');
    expect(s.body).toContain('20:05');
  });

  it('a quiet trip keeps the job headline and adds the route line', () => {
    const s = tripStory(base);
    expect(s.headline).toBeUndefined();
    expect(s.lines).toHaveLength(1);
  });

  it('a night raid outranks everything', () => {
    const s = tripStory({
      ...base,
      night: ['serverRaid'],
      missedWash: { dirty: 1, reason: 'late' },
    });
    expect(s.headline).toContain('บุกอาคารเช่าเซิร์ฟเวอร์');
  });
});
