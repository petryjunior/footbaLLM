import React, { useRef, useState } from 'react';
import { Club, Formation, Language, Player, Position, Tactics } from '../types/game';
import { getPitchZonePosition, getOutOfPositionMultiplier } from '../engine/simulation';
import { t } from '../i18n';
import { RotateCcw, ArrowLeftRight, Plus, UserPlus } from 'lucide-react';

interface TacticsPitchBoardProps {
  club: Club;
  language: Language;
  onUpdateTactics: (tactics: Tactics) => void;
  onSwapPlayers: (playerAId: string, playerBId: string) => void;
  onToggleStarter: (playerId: string) => void;
  /** Maximum allowed starters (11 normally, or 11 - redCards during a match) */
  maxStarters?: number;
}

// Default horizontal coords [x: 0.06..0.82 (GK->FWD), y: 0.1..0.9 (Left->Right)]
export function getPresetFormationCoords(formation: Formation): [number, number][] {
  switch (formation) {
    case '4-3-3':
      return [
        [0.08, 0.5],
        [0.26, 0.15], [0.24, 0.38], [0.24, 0.62], [0.26, 0.85],
        [0.48, 0.25], [0.44, 0.5], [0.48, 0.75],
        [0.72, 0.18], [0.78, 0.5], [0.72, 0.82],
      ];
    case '4-2-3-1':
      return [
        [0.08, 0.5],
        [0.26, 0.15], [0.24, 0.38], [0.24, 0.62], [0.26, 0.85],
        [0.42, 0.35], [0.42, 0.65],
        [0.62, 0.18], [0.62, 0.5], [0.62, 0.82],
        [0.8, 0.5],
      ];
    case '3-5-2':
      return [
        [0.08, 0.5],
        [0.24, 0.25], [0.22, 0.5], [0.24, 0.75],
        [0.48, 0.12], [0.46, 0.34], [0.42, 0.5], [0.46, 0.66], [0.48, 0.88],
        [0.76, 0.36], [0.76, 0.64],
      ];
    case '5-3-2':
      return [
        [0.08, 0.5],
        [0.3, 0.12], [0.24, 0.31], [0.22, 0.5], [0.24, 0.69], [0.3, 0.88],
        [0.5, 0.28], [0.46, 0.5], [0.5, 0.72],
        [0.76, 0.36], [0.76, 0.64],
      ];
    case '3-4-3':
      return [
        [0.08, 0.5],
        [0.24, 0.25], [0.22, 0.5], [0.24, 0.75],
        [0.48, 0.14], [0.45, 0.39], [0.45, 0.61], [0.48, 0.86],
        [0.73, 0.18], [0.79, 0.5], [0.73, 0.82],
      ];
    case '4-4-2':
    case 'Custom':
    default:
      return [
        [0.08, 0.5],
        [0.26, 0.15], [0.24, 0.38], [0.24, 0.62], [0.26, 0.85],
        [0.5, 0.15], [0.47, 0.39], [0.47, 0.61], [0.5, 0.85],
        [0.76, 0.36], [0.76, 0.64],
      ];
  }
}

/** Count outfield players in DEF, MID, FWD zones (excluding the deepest GK slot). */
export function getZoneShapeCounts(coords: [number, number][]): {
  def: number;
  mid: number;
  fwd: number;
} {
  if (coords.length === 0) return { def: 0, mid: 0, fwd: 0 };
  // Exclude the single deepest player (GK) regardless of slot index
  let gkIdx = 0;
  for (let i = 1; i < coords.length; i++) {
    if (coords[i][0] < coords[gkIdx][0]) gkIdx = i;
  }
  let def = 0;
  let mid = 0;
  let fwd = 0;
  coords.forEach(([x], i) => {
    if (i === gkIdx) return;
    const z = getPitchZonePosition(x);
    if (z === 'DEF' || z === 'GK') def++;
    else if (z === 'MID') mid++;
    else fwd++;
  });
  return { def, mid, fwd };
}

/** Detect which standard formation matches the current pitch coordinates, or 'Custom' if none match. */
export function detectFormationFromCoords(coords: [number, number][]): Formation {
  const { def, mid, fwd } = getZoneShapeCounts(coords);
  if (def + mid + fwd < 10) return 'Custom';

  if (def === 4 && mid === 5 && fwd === 1) return '4-2-3-1';
  if (def === 4 && mid === 3 && fwd === 3) return '4-3-3';
  if (def === 4 && mid === 4 && fwd === 2) return '4-4-2';
  if (def === 3 && mid === 5 && fwd === 2) return '3-5-2';
  if (def === 5 && mid === 3 && fwd === 2) return '5-3-2';
  if (def === 3 && mid === 4 && fwd === 3) return '3-4-3';
  return 'Custom';
}

export const TacticsPitchBoard: React.FC<TacticsPitchBoardProps> = ({
  club,
  language,
  onUpdateTactics,
  onSwapPlayers,
  onToggleStarter,
  maxStarters = 11,
}) => {
  const pitchRef = useRef<HTMLDivElement>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const dragMovedRef = useRef(false);

  const posOrder = { GK: 0, DEF: 1, MID: 2, FWD: 3 };
  const rawStarters = club.players.filter((p) => p.isStarter);
  const starterById = new Map(rawStarters.map((p) => [p.id, p]));

  // Keep every starter pinned to their exact formation slot so swapping 1 player never shuffles others!
  const starters: Player[] = [];
  const placed = new Set<string>();
  for (const id of club.tactics.lineupOrder ?? []) {
    const p = starterById.get(id);
    if (p && !placed.has(p.id)) {
      starters.push(p);
      placed.add(p.id);
    }
  }
  const unplaced = rawStarters
    .filter((p) => !placed.has(p.id))
    .sort((a, b) => posOrder[a.position] - posOrder[b.position] || b.rating - a.rating);
  for (const p of unplaced) {
    if (starters.length >= 11) break;
    starters.push(p);
  }

  const bench = [...club.players]
    .filter((p) => !p.isStarter && p.suspendedWeeks === 0 && p.injuredWeeks === 0)
    .sort((a, b) => posOrder[a.position] - posOrder[b.position] || b.rating - a.rating);

  const unavailableReserves = [...club.players]
    .filter((p) => !p.isStarter && (p.suspendedWeeks > 0 || p.injuredWeeks > 0))
    .sort((a, b) => b.rating - a.rating);

  const commitSlotSwap = (idA: string, idB: string) => {
    const currentOrder = starters.map((p) => p.id);
    const idxA = currentOrder.indexOf(idA);
    const idxB = currentOrder.indexOf(idB);
    let nextOrder = [...currentOrder];
    if (idxA !== -1 && idxB !== -1) {
      // Two starters trading spots on the pitch
      [nextOrder[idxA], nextOrder[idxB]] = [nextOrder[idxB], nextOrder[idxA]];
      onUpdateTactics({ ...club.tactics, lineupOrder: nextOrder });
      return;
    }
    if (idxA !== -1 && idxB === -1) {
      nextOrder[idxA] = idB;
    } else if (idxB !== -1 && idxA === -1) {
      nextOrder[idxB] = idA;
    }
    onUpdateTactics({ ...club.tactics, lineupOrder: nextOrder });
    onSwapPlayers(idA, idB);
  };

  const coords: [number, number][] =
    club.tactics.customPositions && club.tactics.customPositions.length === 11
      ? club.tactics.customPositions
      : getPresetFormationCoords(club.tactics.formation);

  // Convert horizontal [x: GK->FWD, y: Left->Right] to vertical pitch CSS % (left%, top%)
  const toScreenPct = (x: number, y: number) => ({
    leftPct: y * 100,
    topPct: (1 - x) * 100,
  });

  const handlePointerDown = (idx: number, e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingIdx(idx);
    dragMovedRef.current = false;
  };

  const handlePointerMove = (idx: number, e: React.PointerEvent) => {
    if (draggingIdx !== idx || !pitchRef.current) return;
    const rect = pitchRef.current.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width; // maps to y (left-right)
    const relY = (e.clientY - rect.top) / rect.height; // maps to 1 - x (top-bottom)

    const newY = Math.max(0.08, Math.min(0.92, relX));
    const newX = Math.max(0.06, Math.min(0.88, 1 - relY));

    const prev = coords[idx];
    if (Math.hypot(newX - prev[0], newY - prev[1]) > 0.015) {
      dragMovedRef.current = true;
    }

    const updated = coords.map((c, i) =>
      i === idx ? ([Number(newX.toFixed(3)), Number(newY.toFixed(3))] as [number, number]) : c
    );
    const detected = detectFormationFromCoords(updated);
    onUpdateTactics({ ...club.tactics, formation: detected, customPositions: updated });
  };

  const handlePointerUp = (idx: number, player: Player) => {
    if (draggingIdx === idx) {
      setDraggingIdx(null);
      if (dragMovedRef.current) {
        // Check if dropped very close to another starter -> swap them and reset slot
        const dropped = coords[idx];
        const targetIdx = coords.findIndex(
          (c, i) => i !== idx && Math.hypot(c[0] - dropped[0], c[1] - dropped[1]) < 0.075
        );
        if (targetIdx !== -1 && starters[targetIdx]) {
          commitSlotSwap(player.id, starters[targetIdx].id);
        }
        return;
      }
    }

    // Click-to-select / swap
    if (!selectedId) {
      setSelectedId(player.id);
    } else if (selectedId === player.id) {
      setSelectedId(null);
    } else {
      commitSlotSwap(selectedId, player.id);
      setSelectedId(null);
    }
  };

  const handleAutoFillXI = () => {
    const needed = maxStarters - starters.length;
    if (needed <= 0) return;
    const candidates = [...bench].sort((a, b) => {
      const aAvail = a.injuredWeeks === 0 && a.suspendedWeeks === 0 ? 1 : 0;
      const bAvail = b.injuredWeeks === 0 && b.suspendedWeeks === 0 ? 1 : 0;
      if (bAvail !== aAvail) return bAvail - aAvail;
      return b.rating - a.rating;
    });
    for (const p of candidates.slice(0, needed)) {
      onToggleStarter(p.id);
    }
    setSelectedId(null);
  };

  const handleEmptySlotClick = () => {
    if (selectedId && bench.some((b) => b.id === selectedId)) {
      onToggleStarter(selectedId);
      setSelectedId(null);
      return;
    }
    const bestSub = [...bench].sort((a, b) => {
      const aAvail = a.injuredWeeks === 0 && a.suspendedWeeks === 0 ? 1 : 0;
      const bAvail = b.injuredWeeks === 0 && b.suspendedWeeks === 0 ? 1 : 0;
      if (bAvail !== aAvail) return bAvail - aAvail;
      return b.rating - a.rating;
    })[0];
    if (bestSub) onToggleStarter(bestSub.id);
  };

  const handleBenchClick = (sub: Player) => {
    if (!selectedId) {
      if (starters.length < maxStarters) {
        onToggleStarter(sub.id);
        return;
      }
      setSelectedId(sub.id);
    } else if (selectedId === sub.id) {
      setSelectedId(null);
    } else {
      commitSlotSwap(selectedId, sub.id);
      setSelectedId(null);
    }
  };

  const isLightKit = [
    '#FFFFFF',
    '#FFDD00',
    '#FDE100',
    '#FFE114',
    '#FDB913',
    '#FFD100',
    '#FFF200',
    '#FBEE23',
  ].includes(club.primaryColor.toUpperCase());

  const shortLastName = (full: string) => {
    const parts = full.split(' ');
    return parts[parts.length - 1];
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Interactive Tactical Pitch */}
      <div className="lg:col-span-7 bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-sm text-slate-100 flex items-center gap-2">
              <span>
                {t(language, 'formation_board')} (
                {(() => {
                  const s = getZoneShapeCounts(coords);
                  return club.tactics.formation === 'Custom'
                    ? `Custom ${s.def}-${s.mid}-${s.fwd}`
                    : club.tactics.formation;
                })()}
                )
              </span>
              {starters.length < maxStarters && (
                <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40">
                  {starters.length}/{maxStarters}
                </span>
              )}
              {maxStarters < 11 && (
                <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40">
                  {maxStarters} {language === 'pt-BR' ? 'em campo' : 'men'}
                </span>
              )}
            </h3>
            <p className="text-[11px] text-slate-400">
              {t(language, 'formation_board_sub')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {starters.length < maxStarters && (
              <button
                onClick={handleAutoFillXI}
                className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {language === 'pt-BR' ? 'Completar XI' : 'Auto-Fill XI'}
              </button>
            )}
            {club.tactics.customPositions && (
              <button
                onClick={() =>
                  onUpdateTactics({
                    ...club.tactics,
                    formation: club.tactics.formation === 'Custom' ? '4-3-3' : club.tactics.formation,
                    customPositions: undefined,
                  })
                }
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                {t(language, 'reset_shape')}
              </button>
            )}
          </div>
        </div>

        <div
          ref={pitchRef}
          className="relative w-full aspect-[4/4.6] max-h-[540px] rounded-xl overflow-hidden border-2 border-emerald-900/80 select-none touch-none"
          style={{
            background:
              'repeating-linear-gradient(180deg, #14532d 0px, #14532d 44px, #166534 44px, #166534 88px)',
          }}
        >
          {/* Pitch Markings SVG */}
          <svg
            viewBox="0 0 100 115"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none opacity-45"
          >
            <rect x="3" y="3" width="94" height="109" fill="none" stroke="white" strokeWidth="0.6" />
            <line x1="3" y1="57.5" x2="97" y2="57.5" stroke="white" strokeWidth="0.6" />
            <circle cx="50" cy="57.5" r="11" fill="none" stroke="white" strokeWidth="0.6" />
            <circle cx="50" cy="57.5" r="0.8" fill="white" />
            {/* Top Penalty Area (Attacking Goal) */}
            <rect x="24" y="3" width="52" height="16" fill="none" stroke="white" strokeWidth="0.6" />
            <rect x="37" y="3" width="26" height="6" fill="none" stroke="white" strokeWidth="0.6" />
            {/* Bottom Penalty Area (Own Goal) */}
            <rect x="24" y="96" width="52" height="16" fill="none" stroke="white" strokeWidth="0.6" />
            <rect x="37" y="106" width="26" height="6" fill="none" stroke="white" strokeWidth="0.6" />
            {/* Tactical Zone Boundaries: FWD (x>=0.64), MID (0.36..0.64), DEF (0.14..0.36), GK (<0.14) */}
            <line x1="3" y1="41.4" x2="97" y2="41.4" stroke="#34d399" strokeWidth="0.45" strokeDasharray="2 2" opacity="0.65" />
            <line x1="3" y1="73.6" x2="97" y2="73.6" stroke="#38bdf8" strokeWidth="0.45" strokeDasharray="2 2" opacity="0.65" />
            <line x1="3" y1="98.9" x2="97" y2="98.9" stroke="#fbbf24" strokeWidth="0.4" strokeDasharray="2 2" opacity="0.6" />
          </svg>

          {/* Tactical Zone Region Labels */}
          <div className="absolute left-2.5 top-[18%] -translate-y-1/2 text-[9px] font-black tracking-widest uppercase text-rose-300/60 pointer-events-none select-none">
            {language === 'pt-BR' ? 'ATA / FWD' : 'FWD ZONE'}
          </div>
          <div className="absolute left-2.5 top-[50%] -translate-y-1/2 text-[9px] font-black tracking-widest uppercase text-emerald-300/60 pointer-events-none select-none">
            {language === 'pt-BR' ? 'MEI / MID' : 'MID ZONE'}
          </div>
          <div className="absolute left-2.5 top-[75%] -translate-y-1/2 text-[9px] font-black tracking-widest uppercase text-sky-300/60 pointer-events-none select-none">
            {language === 'pt-BR' ? 'DEF' : 'DEF ZONE'}
          </div>
          <div className="absolute left-2.5 top-[92%] -translate-y-1/2 text-[9px] font-black tracking-widest uppercase text-amber-300/60 pointer-events-none select-none">
            {language === 'pt-BR' ? 'GOL' : 'GK'}
          </div>

          {/* Draggable Starter Tokens */}
          {starters.map((p, idx) => {
            const [x, y] = coords[idx] ?? [0.5, 0.5];
            const { leftPct, topPct } = toScreenPct(x, y);
            const isSelected = selectedId === p.id;
            const isDragging = draggingIdx === idx;
            const zonePos: Position = getPitchZonePosition(x);
            const oopMult = getOutOfPositionMultiplier(p.position, zonePos);
            const isOutOfPos = zonePos !== p.position;
            const effectiveOvr = Math.round(p.rating * oopMult);
            const isGK = zonePos === 'GK';

            return (
              <div
                key={p.id}
                onPointerDown={(e) => handlePointerDown(idx, e)}
                onPointerMove={(e) => handlePointerMove(idx, e)}
                onPointerUp={() => handlePointerUp(idx, p)}
                style={{
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                }}
                title={
                  isOutOfPos
                    ? language === 'pt-BR'
                      ? `${p.name} (${p.position} jogando como ${zonePos} — efetivo ${effectiveOvr} OVR)`
                      : `${p.name} (natural ${p.position} playing in ${zonePos} zone — effective ${effectiveOvr} OVR)`
                    : `${p.name} (${zonePos}, ${p.rating} OVR)`
                }
                className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center cursor-grab active:cursor-grabbing transition-shadow ${
                  isDragging ? 'z-30 scale-110' : isSelected ? 'z-20 scale-105' : 'z-10'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center font-black text-xs border-2 shadow-lg ${
                    isSelected
                      ? 'ring-4 ring-emerald-400/70 border-emerald-300'
                      : isOutOfPos
                      ? 'border-amber-400 ring-2 ring-amber-400/40'
                      : 'border-white/90'
                  }`}
                  style={{
                    backgroundColor: isGK ? '#eab308' : club.primaryColor,
                    color: isGK || isLightKit ? '#0f172a' : '#ffffff',
                  }}
                >
                  {effectiveOvr}
                </div>
                <div className="mt-1 px-1.5 py-0.5 rounded bg-slate-950/90 border border-white/15 text-[10px] font-bold text-slate-100 whitespace-nowrap shadow flex items-center gap-1">
                  <span
                    className={`text-[8px] font-black px-1 rounded ${
                      isOutOfPos
                        ? 'bg-amber-500/25 text-amber-300'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {zonePos}
                  </span>
                  {shortLastName(p.name)}
                  {p.suspendedWeeks > 0 && (
                    <span className="px-1 rounded bg-rose-500 text-white text-[8px] font-black">
                      SUSP
                    </span>
                  )}
                  {p.injuredWeeks > 0 && (
                    <span className="px-1 rounded bg-orange-500 text-slate-950 text-[8px] font-black">
                      INJ
                    </span>
                  )}
                </div>
                {/* Live Stamina / Fitness Bar */}
                <div
                  className="mt-0.5 w-12 h-1.5 rounded-full bg-slate-950/90 border border-white/15 overflow-hidden shadow"
                  title={`${language === 'pt-BR' ? 'Energia' : 'Stamina'}: ${p.fitness}%`}
                >
                  <div
                    className={`h-full transition-all ${
                      p.fitness >= 75
                        ? 'bg-emerald-400'
                        : p.fitness >= 55
                          ? 'bg-amber-400'
                          : 'bg-rose-500'
                    }`}
                    style={{ width: `${Math.max(8, Math.min(100, p.fitness))}%` }}
                  />
                </div>
              </div>
            );
          })}
          {/* Empty Formation Slots ONLY when < maxStarters (hidden when down to 10 men from a red card!) */}
          {starters.length < maxStarters &&
            coords.slice(starters.length, maxStarters).map(([x, y], emptyIdx) => {
              const { leftPct, topPct } = toScreenPct(x, y);
              return (
                <button
                  key={`empty_${emptyIdx}`}
                  type="button"
                  onClick={handleEmptySlotClick}
                  style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                  title={
                    language === 'pt-BR'
                      ? 'Clique para preencher esta vaga titular'
                      : 'Click to fill this empty starter slot'
                  }
                  className="absolute -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center cursor-pointer group"
                >
                  <div className="w-10 h-10 rounded-full flex items-center justify-center border-2 border-dashed border-amber-400/80 bg-slate-950/60 text-amber-300 group-hover:bg-amber-500/20 group-hover:scale-110 transition">
                    <Plus className="w-4 h-4" />
                  </div>
                  <div className="mt-1 px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-[9px] font-bold text-amber-200 whitespace-nowrap">
                    {language === 'pt-BR' ? 'VAGA' : 'EMPTY'}
                  </div>
                </button>
              );
            })}
        </div>
      </div>

      {/* Quick Bench / Swap Panel */}
      <div className="lg:col-span-5 bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex flex-col max-h-[600px]">
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-bold text-sm text-slate-100 flex items-center gap-1.5">
            <ArrowLeftRight className="w-4 h-4 text-emerald-400" />
            {t(language, 'subs_reserves')} ({bench.length})
          </h3>
          {selectedId && (
            <span className="text-[11px] text-emerald-400 font-semibold animate-pulse">
              {language === 'pt-BR' ? 'Clique em outro jogador para trocar' : 'Click a player to swap'}
            </span>
          )}
        </div>
        <p className="text-[11px] text-slate-400 mb-3">
          {starters.length < 11
            ? language === 'pt-BR'
              ? `Você tem apenas ${starters.length}/11 titulares! Clique em um reserva abaixo para colocá-lo no time titular.`
              : `You only have ${starters.length}/11 starters! Click any bench player below to add them to your XI.`
            : language === 'pt-BR'
            ? 'Clique em um titular no campo e depois em um reserva abaixo para fazer a troca.'
            : 'Click any starter on the pitch, then click a bench player below to bring them into the XI.'}
        </p>

        <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
          {bench.map((p) => {
            const isSelected = selectedId === p.id;
            return (
              <button
                key={p.id}
                onClick={() => handleBenchClick(p)}
                className={`w-full text-left px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                  isSelected
                    ? 'bg-emerald-500/20 border-emerald-400'
                    : 'bg-slate-950/70 border-slate-800 hover:bg-slate-800/60'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-slate-100 truncate">{p.name}</div>
                  <div className="text-[10px] text-slate-400 flex items-center gap-1.5">
                    <span>
                      {p.position} • {p.age}y
                    </span>
                    <span
                      className={`font-mono font-bold ${
                        p.fitness >= 75
                          ? 'text-emerald-400'
                          : p.fitness >= 55
                            ? 'text-amber-400'
                            : 'text-rose-400'
                      }`}
                    >
                      {p.fitness}%
                    </span>
                  </div>
                  <div className="mt-1 w-full max-w-[110px] h-1 rounded-full bg-slate-900 overflow-hidden">
                    <div
                      className={`h-full ${
                        p.fitness >= 75
                          ? 'bg-emerald-400'
                          : p.fitness >= 55
                            ? 'bg-amber-400'
                            : 'bg-rose-500'
                      }`}
                      style={{ width: `${Math.max(8, Math.min(100, p.fitness))}%` }}
                    />
                  </div>
                </div>
                <span className="font-mono font-bold text-emerald-400 px-2 py-0.5 rounded bg-slate-900">
                  {p.rating}
                </span>
              </button>
            );
          })}

          {unavailableReserves.length > 0 && (
            <div className="pt-3 mt-2 border-t border-slate-800/80 space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-rose-400/90 px-1">
                {language === 'pt-BR'
                  ? `Indisponíveis (${unavailableReserves.length})`
                  : `Unavailable (${unavailableReserves.length})`}
              </div>
              {unavailableReserves.map((p) => (
                <div
                  key={p.id}
                  className="w-full px-3 py-2 rounded-xl border border-slate-800/70 bg-slate-950/40 text-xs flex items-center justify-between gap-2 opacity-65 select-none"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-300 truncate flex items-center gap-1.5">
                      <span>{p.name}</span>
                      {p.suspendedWeeks > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[9px] font-black">
                          SUSP {p.suspendedWeeks}w
                        </span>
                      )}
                      {p.injuredWeeks > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-300 border border-orange-500/40 text-[9px] font-black">
                          INJ {p.injuredWeeks}w
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {p.position} • {p.age}y • Fit {p.fitness}%
                    </div>
                  </div>
                  <span className="font-mono font-bold text-slate-500 px-2 py-0.5 rounded bg-slate-900">
                    {p.rating}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
