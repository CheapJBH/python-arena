import { BUDGET, PASSIVES, RADARS, SKILLS, WEAPONS, loadoutCost } from '@arena/shared';
import type { ChassisId, Loadout, PassiveId, RadarId, SkillId, WeaponId } from '@arena/shared';

const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];
const SKILL_IDS = Object.keys(SKILLS) as SkillId[];
const PASSIVE_IDS = Object.keys(PASSIVES) as PassiveId[];
const RADAR_IDS = Object.keys(RADARS) as RadarId[];

export function LoadoutEditor({ value, onChange, chassis }: { value: Loadout; onChange: (next: Loadout) => void; chassis: ChassisId }) {
  const cost = loadoutCost(value);
  const over = cost > BUDGET;

  function set<K extends keyof Loadout>(key: K, next: Loadout[K]): void {
    onChange({ ...value, [key]: next });
  }

  function togglePassive(id: PassiveId): void {
    const has = value.passives.includes(id);
    if (has) {
      const rest = value.passives.filter((p) => p !== id);
      while (rest.length < 2) rest.push('sensor');
      set('passives', rest.slice(0, 2));
    } else {
      set('passives', [value.passives[1] ?? 'sensor', id]);
    }
  }

  return (
    <div className="stack gap-16">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="upper muted">LOADOUT · {chassis}</span>
        <span className="mono" style={{ fontSize: 12, color: over ? 'var(--accent)' : 'var(--ink)' }}>{cost} / {BUDGET} 点</span>
      </div>
      <div className="bar"><i style={{ width: `${Math.min(100, (cost / BUDGET) * 100)}%`, background: over ? 'var(--accent)' : 'var(--ink)' }} /></div>

      <Slot label="主武器" ids={WEAPON_IDS} active={value.primary} onPick={(id) => set('primary', id as WeaponId)}
        render={(id) => `${WEAPONS[id as WeaponId].name} · ${WEAPONS[id as WeaponId].cost}`} />
      <Slot label="副武器" ids={WEAPON_IDS} active={value.secondary} onPick={(id) => set('secondary', id as WeaponId)}
        render={(id) => `${WEAPONS[id as WeaponId].name} · ${WEAPONS[id as WeaponId].cost}`} />
      <Slot label="主动技能" ids={SKILL_IDS} active={value.skill} onPick={(id) => set('skill', id as SkillId)}
        render={(id) => `${SKILLS[id as SkillId].name} · ${SKILLS[id as SkillId].cost}`} />
      <Slot label="被动模块（选 2）" ids={PASSIVE_IDS} active={value.passives} multi onPick={(id) => togglePassive(id as PassiveId)}
        render={(id) => `${PASSIVES[id as PassiveId].name} · ${PASSIVES[id as PassiveId].cost}`} />
      <Slot label="雷达" ids={RADAR_IDS} active={value.radar} onPick={(id) => set('radar', id as RadarId)}
        render={(id) => `${RADARS[id as RadarId].name} · ${RADARS[id as RadarId].cost}`} />

      <div className="muted" style={{ fontSize: 11, lineHeight: 1.7 }}>
        {WEAPONS[value.primary].desc} / {SKILLS[value.skill].desc}
      </div>
    </div>
  );
}

function Slot({
  label,
  ids,
  active,
  onPick,
  render,
  multi = false,
}: {
  label: string;
  ids: string[];
  active: string | string[];
  onPick: (id: string) => void;
  render: (id: string) => string;
  multi?: boolean;
}) {
  const isActive = (id: string) => (Array.isArray(active) ? active.includes(id) : active === id);
  return (
    <div>
      <div className="upper muted" style={{ marginBottom: 8 }}>{label}</div>
      <div className="row wrap gap-4">
        {ids.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => onPick(id)}
            className={`tag ${isActive(id) ? 'solid' : ''}`}
            style={{ height: 28, padding: '0 10px', cursor: 'pointer', background: isActive(id) ? 'var(--ink)' : 'transparent', color: isActive(id) ? 'var(--paper)' : 'var(--mute)', borderColor: isActive(id) ? 'var(--ink)' : 'var(--line)', fontSize: 11, fontFamily: 'var(--font-mono)' }}
            aria-pressed={multi ? isActive(id) : undefined}
          >
            {render(id) || id}
          </button>
        ))}
      </div>
    </div>
  );
}
