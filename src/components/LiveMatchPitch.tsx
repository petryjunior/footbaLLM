import React, { useEffect, useRef } from 'react';
import { Club, Formation, MatchEvent } from '../types/game';

interface LiveMatchPitchProps {
  homeClub: Club;
  awayClub: Club;
  minute: number; // 0 to 90
  isPlaying: boolean;
  speed: 1 | 2 | 4;
  events: MatchEvent[];
  homePossessionPct: number;
  homeRedCount?: number;
  awayRedCount?: number;
  pendingGoal?: MatchEvent | null;
  onGoalBallInNet?: (goal: MatchEvent) => void;
}

// Normalized formation coordinates for Home team attacking LEFT -> RIGHT
function getFormationCoords(formation: Formation): [number, number][] {
  switch (formation) {
    case '4-3-3':
      return [
        [0.06, 0.5],
        [0.2, 0.16], [0.18, 0.38], [0.18, 0.62], [0.2, 0.84],
        [0.37, 0.26], [0.34, 0.5], [0.37, 0.74],
        [0.54, 0.18], [0.58, 0.5], [0.54, 0.82],
      ];
    case '4-2-3-1':
      return [
        [0.06, 0.5],
        [0.2, 0.16], [0.18, 0.38], [0.18, 0.62], [0.2, 0.84],
        [0.32, 0.36], [0.32, 0.64],
        [0.47, 0.18], [0.47, 0.5], [0.47, 0.82],
        [0.59, 0.5],
      ];
    case '3-5-2':
      return [
        [0.06, 0.5],
        [0.19, 0.26], [0.17, 0.5], [0.19, 0.74],
        [0.36, 0.14], [0.35, 0.35], [0.32, 0.5], [0.35, 0.65], [0.36, 0.86],
        [0.56, 0.38], [0.56, 0.62],
      ];
    case '5-3-2':
      return [
        [0.06, 0.5],
        [0.22, 0.12], [0.18, 0.32], [0.17, 0.5], [0.18, 0.68], [0.22, 0.88],
        [0.36, 0.3], [0.33, 0.5], [0.36, 0.7],
        [0.55, 0.38], [0.55, 0.62],
      ];
    case '3-4-3':
      return [
        [0.06, 0.5],
        [0.19, 0.26], [0.17, 0.5], [0.19, 0.74],
        [0.37, 0.15], [0.34, 0.4], [0.34, 0.6], [0.37, 0.85],
        [0.54, 0.18], [0.58, 0.5], [0.54, 0.82],
      ];
    case '4-4-2':
    default:
      return [
        [0.06, 0.5],
        [0.2, 0.16], [0.18, 0.38], [0.18, 0.62], [0.2, 0.84],
        [0.38, 0.16], [0.35, 0.4], [0.35, 0.6], [0.38, 0.84],
        [0.56, 0.38], [0.56, 0.62],
      ];
  }
}

function colorsTooClose(hex1: string, hex2: string): boolean {
  const parse = (h: string) => {
    const clean = h.replace('#', '');
    if (clean.length !== 6) return [128, 128, 128];
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  };
  const [r1, g1, b1] = parse(hex1);
  const [r2, g2, b2] = parse(hex2);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2) < 110;
}

interface SimState {
  phase: 'kickoff' | 'dribble' | 'pass' | 'goal_buildup' | 'box_pass' | 'shot' | 'goal_celebration';
  team: 'home' | 'away';
  carrierIdx: number;
  targetIdx: number;
  timer: number; // ticks spent in current phase
  passFrom: { x: number; y: number };
  passTo: { x: number; y: number };
  ball: { x: number; y: number };
  homePos: { x: number; y: number }[];
  awayPos: { x: number; y: number }[];
  lastHandledGoalMinute: number;
  lastHandledChanceMinute: number;
  shotWillScore: boolean;
  shotCooldown: number;
  activeGoalEvent: MatchEvent | null;
}

export const LiveMatchPitch: React.FC<LiveMatchPitchProps> = ({
  homeClub,
  awayClub,
  minute,
  isPlaying,
  speed,
  events,
  homePossessionPct,
  homeRedCount = 0,
  awayRedCount = 0,
  pendingGoal = null,
  onGoalBallInNet,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onGoalBallInNetRef = useRef(onGoalBallInNet);
  onGoalBallInNetRef.current = onGoalBallInNet;

  const isSecondHalf = minute > 45;
  const homeDir = isSecondHalf ? -1 : 1;
  const awayDir = -homeDir;

  const rawHomeBase =
    homeClub.tactics.customPositions && homeClub.tactics.customPositions.length === 11
      ? homeClub.tactics.customPositions.map(([x, y]) => [x * 0.72, y] as [number, number])
      : getFormationCoords(homeClub.tactics.formation);
  const rawAwayBase =
    awayClub.tactics.customPositions && awayClub.tactics.customPositions.length === 11
      ? awayClub.tactics.customPositions.map(([x, y]) => [x * 0.72, y] as [number, number])
      : getFormationCoords(awayClub.tactics.formation);

  // Swap ends after Halftime (minute > 45)!
  const homeBase = isSecondHalf
    ? rawHomeBase.map(([x, y]) => [1 - x, 1 - y] as [number, number])
    : rawHomeBase;
  const awayBase = isSecondHalf
    ? rawAwayBase
    : rawAwayBase.map(([x, y]) => [1 - x, 1 - y] as [number, number]);

  const simRef = useRef<SimState>({
    phase: 'kickoff',
    team: 'home',
    carrierIdx: 9,
    targetIdx: 6,
    timer: 0,
    passFrom: { x: 0.5, y: 0.5 },
    passTo: { x: 0.4, y: 0.5 },
    ball: { x: 0.5, y: 0.5 },
    homePos: homeBase.map(([x, y]) => ({ x, y })),
    awayPos: awayBase.map(([x, y]) => ({ x, y })),
    lastHandledGoalMinute: -1,
    lastHandledChanceMinute: -1,
    shotWillScore: false,
    shotCooldown: 0,
    activeGoalEvent: null,
  });

  // Reset positions on new match kickoff OR when swapping ends for the 2nd half (minute 46)
  useEffect(() => {
    if (minute === 0 || minute === 46) {
      simRef.current = {
        ...simRef.current,
        phase: 'kickoff',
        team: minute === 46 ? 'away' : 'home',
        carrierIdx: 9,
        targetIdx: 6,
        timer: 0,
        passFrom: { x: 0.5, y: 0.5 },
        passTo: { x: minute === 46 ? 0.6 : 0.4, y: 0.5 },
        ball: { x: 0.5, y: 0.5 },
        homePos: homeBase.map(([x, y]) => ({ x, y })),
        awayPos: awayBase.map(([x, y]) => ({ x, y })),
        ...(minute === 0
          ? { lastHandledGoalMinute: -1, lastHandledChanceMinute: -1 }
          : {}),
      };
    }
  }, [minute === 0, minute === 46, homeClub.id, awayClub.id]);

  const awayFill = colorsTooClose(homeClub.primaryColor, awayClub.primaryColor)
    ? awayClub.secondaryColor === homeClub.primaryColor
      ? '#facc15'
      : awayClub.secondaryColor
    : awayClub.primaryColor;

  const activeGoal = events.find(
    (e) => e.type === 'goal' && minute >= e.minute && minute <= e.minute + 1
  );
  const upcomingGoal = events.find(
    (e) => e.type === 'goal' && minute >= e.minute - 2 && minute < e.minute
  );
  const activeChance = events.find(
    (e) => e.type === 'chance' && minute === e.minute
  );

  useEffect(() => {
    let rafId = 0;

    const render = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const s = simRef.current;
      // Scaled proportionally to match clock speed (1x=1150ms, 2x=550ms, 4x=200ms)
      const stepMult = speed === 1 ? 0.55 : speed === 2 ? 1.05 : 2.0;

      if (isPlaying && minute > 0 && minute < 90) {
        s.timer += 1 * stepMult;
        if (s.shotCooldown > 0) s.shotCooldown = Math.max(0, s.shotCooldown - stepMult);

        // Trigger build-up for upcoming goal!
        if (upcomingGoal) {
          const scoringTeam: 'home' | 'away' =
            upcomingGoal.clubId === homeClub.id ? 'home' : 'away';
          if (s.team !== scoringTeam && s.phase !== 'shot') {
            s.team = scoringTeam;
            s.carrierIdx = 7; // midfielder starts the attack
            s.phase = 'dribble';
            s.timer = 0;
          }
        }

        // Trigger natural run-of-play goal buildup (NO teleporting, ball flows smoothly into box & net!)
        const goalToPlay = pendingGoal ?? activeGoal;
        if (goalToPlay && s.lastHandledGoalMinute !== goalToPlay.minute) {
          s.lastHandledGoalMinute = goalToPlay.minute;
          s.activeGoalEvent = goalToPlay;
          const scoringTeam: 'home' | 'away' =
            goalToPlay.clubId === homeClub.id ? 'home' : 'away';
          s.team = scoringTeam;
          const teamArrG = scoringTeam === 'home' ? s.homePos : s.awayPos;
          // Pick the midfielder/winger closest to the current ball to carry the attack forward naturally
          let bestCarrier = 7;
          let bestDist = 999;
          for (const idx of [5, 6, 7, 8, 9, 10]) {
            const p = teamArrG[idx];
            if (!p) continue;
            const d = Math.hypot(p.x - s.ball.x, p.y - s.ball.y);
            if (d < bestDist) {
              bestDist = d;
              bestCarrier = idx;
            }
          }
          const strikerIdx = bestCarrier === 9 ? 10 : 9;
          s.carrierIdx = bestCarrier;
          s.targetIdx = strikerIdx;
          s.shotWillScore = true;
          s.phase = 'goal_buildup';
          s.timer = 0;
        } else if (
          !pendingGoal &&
          activeChance &&
          s.lastHandledChanceMinute !== activeChance.minute &&
          s.phase !== 'shot' &&
          s.phase !== 'goal_buildup' &&
          s.phase !== 'box_pass' &&
          s.phase !== 'goal_celebration'
        ) {
          s.lastHandledChanceMinute = activeChance.minute;
          const attTeam: 'home' | 'away' =
            activeChance.clubId === homeClub.id ? 'home' : 'away';
          const chanceDir = attTeam === 'home' ? homeDir : awayDir;
          s.team = attTeam;
          const teamArrC = attTeam === 'home' ? s.homePos : s.awayPos;
          const boxX = chanceDir > 0 ? 0.79 + Math.random() * 0.06 : 0.21 - Math.random() * 0.06;
          const boxY = 0.34 + Math.random() * 0.32;
          const assistX = chanceDir > 0 ? 0.67 + Math.random() * 0.05 : 0.33 - Math.random() * 0.05;
          const assistY = 0.3 + Math.random() * 0.4;
          teamArrC[8] = { x: assistX, y: assistY };
          teamArrC[10] = { x: boxX, y: boxY };
          s.carrierIdx = 8;
          s.targetIdx = 10;
          s.passFrom = { x: assistX, y: assistY };
          s.passTo = { x: boxX, y: boxY };
          s.shotWillScore = false;
          s.phase = 'box_pass';
          s.timer = 0;
        }

        // State machine for realistic passing & movement
        const teamArr = s.team === 'home' ? s.homePos : s.awayPos;
        const carrier = teamArr[s.carrierIdx];

        if (s.phase === 'kickoff') {
          s.ball.x += (0.5 - s.ball.x) * 0.2;
          s.ball.y += (0.5 - s.ball.y) * 0.2;
          if (s.timer > 22) {
            s.phase = 'pass';
            s.passFrom = { x: 0.5, y: 0.5 };
            s.targetIdx = 6;
            const tPos = teamArr[s.targetIdx];
            s.passTo = { x: tPos.x, y: tPos.y };
            s.timer = 0;
          }
        } else if (s.phase === 'dribble') {
          const dir = s.team === 'home' ? homeDir : awayDir;
          const isGK = s.carrierIdx === 0;
          const isDef = s.carrierIdx >= 1 && s.carrierIdx <= 4;

          if (isGK) {
            // Goalkeeper holds the ball safely in the box, then distributes cleanly out to defense or upfield!
            s.ball.x += (carrier.x + dir * 0.015 - s.ball.x) * 0.35;
            s.ball.y += (carrier.y - s.ball.y) * 0.35;
            if (s.timer > 14) {
              // 55% long clearance/kick up to midfield/wings, 45% short pass to fullback/CB
              const targets = Math.random() < 0.55 ? [5, 6, 7, 8] : [1, 2, 3, 4];
              const nextIdx = targets[Math.floor(Math.random() * targets.length)];
              s.targetIdx = nextIdx;
              s.passFrom = { x: s.ball.x, y: s.ball.y };
              s.passTo = { x: teamArr[nextIdx].x, y: teamArr[nextIdx].y };
              s.phase = 'pass';
              s.timer = 0;
            }
          } else {
            // Outfield player dribbles forward (with slight lateral weave for natural movement)
            carrier.x = Math.max(0.08, Math.min(0.92, carrier.x + dir * 0.0024 * stepMult));
            s.ball.x += (carrier.x + dir * 0.012 - s.ball.x) * 0.35;
            s.ball.y += (carrier.y - s.ball.y) * 0.35;

            const inShootingRange = dir > 0 ? carrier.x >= 0.8 : carrier.x <= 0.2;
            const inOwnBox = dir > 0 ? carrier.x <= 0.26 : carrier.x >= 0.74;

            if (inOwnBox && isDef && s.timer > 12) {
              // Defender under pressure clears or plays cleanly up the pitch into midfield!
              const clearTargets = [5, 6, 7, 8, 9];
              const nextIdx = clearTargets[Math.floor(Math.random() * clearTargets.length)];
              s.targetIdx = nextIdx;
              s.passFrom = { x: s.ball.x, y: s.ball.y };
              s.passTo = { x: teamArr[nextIdx].x, y: teamArr[nextIdx].y };
              s.phase = 'pass';
              s.timer = 0;
            } else if (
              inShootingRange &&
              s.shotCooldown <= 0 &&
              s.timer > 22 &&
              Math.random() < 0.14
            ) {
              // Occasional realistic shot on goal from the box (scaled to match clock speed)
              s.passFrom = { x: carrier.x, y: carrier.y };
              s.passTo = {
                x: dir > 0 ? 0.95 : 0.05,
                y: 0.43 + Math.random() * 0.14,
              };
              s.shotWillScore = false;
              s.shotCooldown = 220;
              s.phase = 'shot';
              s.timer = 0;
            } else if (s.timer > 28) {
              // Decide: defensive tackle/clearance OR varied passing (build-up, wing switch, recycle)
              const keepChance =
                upcomingGoal &&
                ((upcomingGoal.clubId === homeClub.id && s.team === 'home') ||
                  (upcomingGoal.clubId === awayClub.id && s.team === 'away'))
                  ? 0.96
                  : isDef
                  ? 0.84
                  : s.team === 'home'
                  ? 0.64 + (homePossessionPct - 50) * 0.008
                  : 0.64 + (50 - homePossessionPct) * 0.008;

              if (Math.random() > keepChance) {
                // Interception / tackle -> defender immediately wins it and clears/moves it upfield!
                s.team = s.team === 'home' ? 'away' : 'home';
                const newArr = s.team === 'home' ? s.homePos : s.awayPos;
                let bestIdx = 5;
                let bestDist = 999;
                newArr.forEach((p, idx) => {
                  if (idx === 0) return;
                  const d = Math.hypot(p.x - s.ball.x, p.y - s.ball.y);
                  if (d < bestDist) {
                    bestDist = d;
                    bestIdx = idx;
                  }
                });
                s.carrierIdx = bestIdx;
                // If won deep by a defender, launch a quick clearance pass up to midfield!
                if (bestIdx <= 4) {
                  const outlet = [5, 6, 7, 8][Math.floor(Math.random() * 4)];
                  s.targetIdx = outlet;
                  s.passFrom = { x: s.ball.x, y: s.ball.y };
                  s.passTo = { x: newArr[outlet].x, y: newArr[outlet].y };
                  s.phase = 'pass';
                  s.timer = 0;
                } else {
                  s.phase = 'dribble';
                  s.timer = 0;
                }
              } else {
                // Varied passing options: build-up, wing switches, midfield triangles, occasional backpass
                let candidates: number[];
                if (isDef) candidates = [1, 2, 3, 4, 5, 6, 7, 8];
                else if (s.carrierIdx <= 7) candidates = [2, 3, 5, 6, 7, 8, 9, 10];
                else candidates = [5, 6, 7, 8, 9, 10];

                const filtered = candidates.filter((i) => i !== s.carrierIdx);
                const nextIdx = filtered[Math.floor(Math.random() * filtered.length)] ?? 6;
                s.targetIdx = nextIdx;
                s.passFrom = { x: s.ball.x, y: s.ball.y };
                s.passTo = { x: teamArr[nextIdx].x, y: teamArr[nextIdx].y };
                s.phase = 'pass';
                s.timer = 0;
              }
            }
          }
        } else if (s.phase === 'goal_buildup') {
          // Natural attacking run: carrier dribbles forward while striker makes a run into the box
          const dir = s.team === 'home' ? homeDir : awayDir;
          const striker = teamArr[s.targetIdx];
          const targetBoxX = dir > 0 ? 0.85 : 0.15;
          const targetBoxY = 0.44 + (s.lastHandledGoalMinute % 3) * 0.06;
          // Move carrier smoothly toward edge of the box
          const targetCarrierX = dir > 0 ? 0.72 : 0.28;
          carrier.x += (targetCarrierX - carrier.x) * Math.min(0.12, 0.075 * stepMult);
          s.ball.x += (carrier.x + dir * 0.014 - s.ball.x) * 0.32;
          s.ball.y += (carrier.y - s.ball.y) * 0.32;
          // Striker makes a sharp run into the penalty area
          if (striker) {
            striker.x += (targetBoxX - striker.x) * Math.min(0.14, 0.085 * stepMult);
            striker.y += (targetBoxY - striker.y) * Math.min(0.14, 0.085 * stepMult);
          }
          const carrierReady = dir > 0 ? carrier.x >= 0.66 : carrier.x <= 0.34;
          const strikerReady = striker
            ? dir > 0
              ? striker.x >= 0.78
              : striker.x <= 0.22
            : true;
          if ((carrierReady && strikerReady && s.timer > 14) || s.timer > 42) {
            s.passFrom = { x: s.ball.x, y: s.ball.y };
            s.passTo = {
              x: striker ? striker.x : targetBoxX,
              y: striker ? striker.y : targetBoxY,
            };
            s.phase = 'box_pass';
            s.timer = 0;
          }
        } else if (s.phase === 'box_pass') {
          // Crisp through-ball into the box, immediately followed by a close-range strike!
          const duration = 16;
          const p = Math.min(1, s.timer / duration);
          const ease = 1 - Math.pow(1 - p, 2);
          const strikerLive = teamArr[s.targetIdx];
          const destX = strikerLive ? strikerLive.x : s.passTo.x;
          const destY = strikerLive ? strikerLive.y : s.passTo.y;
          s.ball.x = s.passFrom.x + (destX - s.passFrom.x) * ease;
          s.ball.y = s.passFrom.y + (destY - s.passFrom.y) * ease;
          if (p >= 1) {
            const shotDir = s.team === 'home' ? homeDir : awayDir;
            s.carrierIdx = s.targetIdx;
            s.passFrom = { x: destX, y: destY };
            s.passTo = {
              x: s.shotWillScore ? (shotDir > 0 ? 0.99 : 0.01) : shotDir > 0 ? 0.95 : 0.05,
              y: 0.44 + Math.random() * 0.12,
            };
            s.phase = 'shot';
            s.timer = 0;
          }
        } else if (s.phase === 'pass') {
          const duration = 22;
          const p = Math.min(1, s.timer / duration);
          // Smooth ease-out pass trajectory
          const ease = 1 - Math.pow(1 - p, 2);
          const targetLive = teamArr[s.targetIdx];
          s.ball.x = s.passFrom.x + (targetLive.x - s.passFrom.x) * ease;
          s.ball.y = s.passFrom.y + (targetLive.y - s.passFrom.y) * ease;
          if (p >= 1) {
            s.carrierIdx = s.targetIdx;
            s.phase = 'dribble';
            s.timer = 0;
          }
        } else if (s.phase === 'shot') {
          const duration = 16;
          const p = Math.min(1, s.timer / duration);
          s.ball.x = s.passFrom.x + (s.passTo.x - s.passFrom.x) * p;
          s.ball.y = s.passFrom.y + (s.passTo.y - s.passFrom.y) * p;
          if (p >= 1) {
            if (s.shotWillScore) {
              s.phase = 'goal_celebration';
              s.shotWillScore = false;
              s.timer = 0;
              const scored = s.activeGoalEvent;
              s.activeGoalEvent = null;
              if (scored && onGoalBallInNetRef.current) {
                onGoalBallInNetRef.current(scored);
              }
            } else {
              // Goalkeeper save -> keeper collects and starts next phase
              s.team = s.team === 'home' ? 'away' : 'home';
              s.carrierIdx = 0;
              s.phase = 'dribble';
              s.timer = 0;
            }
          }
        } else if (s.phase === 'goal_celebration') {
          if (s.timer > 42) {
            // Reset to center spot kickoff for conceding team!
            s.team = s.team === 'home' ? 'away' : 'home';
            s.carrierIdx = 9;
            s.phase = 'kickoff';
            s.timer = 0;
          }
        }

        // Update all 22 players smoothly toward tactical shape relative to ball position
        const bx = s.ball.x;
        const by = s.ball.y;

        const updateTeamPositions = (
          posArr: { x: number; y: number }[],
          baseCoords: [number, number][],
          isHome: boolean
        ) => {
          const hasBall = (isHome && s.team === 'home') || (!isHome && s.team === 'away');
          const dir = isHome ? homeDir : awayDir;
          const attPush = hasBall ? dir * 0.08 : -dir * 0.05;

          posArr.forEach((p, idx) => {
            const [baseX, baseY] = baseCoords[idx];
            const isGK = idx === 0;
            const isCarrier = hasBall && idx === s.carrierIdx && s.phase === 'dribble';
            if (isCarrier) return;

            let desiredX = isGK
              ? baseX + (bx - 0.5) * 0.03
              : baseX + (bx - 0.5) * 0.42 + attPush;
            let desiredY = isGK
              ? 0.5 + (by - 0.5) * 0.16
              : baseY + (by - 0.5) * 0.2;

            // During goal build-up, push attacking striker into the box!
            if (upcomingGoal && hasBall && idx >= 8) {
              desiredX = dir > 0 ? Math.min(0.87, desiredX + 0.12) : Math.max(0.13, desiredX - 0.12);
            }

            // Defending nearest midfielder presses the ball carrier
            if (!hasBall && !isGK && idx === 6) {
              desiredX = p.x + (bx - p.x) * 0.35;
              desiredY = p.y + (by - p.y) * 0.35;
            }

            desiredX = Math.max(0.04, Math.min(0.96, desiredX));
            desiredY = Math.max(0.07, Math.min(0.93, desiredY));

            p.x += (desiredX - p.x) * 0.06 * stepMult;
            p.y += (desiredY - p.y) * 0.06 * stepMult;
          });
        };

        updateTeamPositions(s.homePos, homeBase, true);
        updateTeamPositions(s.awayPos, awayBase, false);
      }

      // === RENDER PITCH ===
      const W = canvas.width;
      const H = canvas.height;
      const pad = 22;
      const pw = W - pad * 2;
      const ph = H - pad * 2;

      ctx.fillStyle = '#0f3d23';
      ctx.fillRect(0, 0, W, H);
      const stripes = 12;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#14532d' : '#166534';
        ctx.fillRect(pad + (pw / stripes) * i, pad, pw / stripes + 1, ph);
      }

      // Pitch markings
      ctx.strokeStyle = 'rgba(255,255,255,0.48)';
      ctx.lineWidth = 2;
      ctx.strokeRect(pad, pad, pw, ph);

      ctx.beginPath();
      ctx.moveTo(W / 2, pad);
      ctx.lineTo(W / 2, H - pad);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(W / 2, H / 2, ph * 0.16, 0, Math.PI * 2);
      ctx.stroke();

      const boxW = pw * 0.14;
      const boxH = ph * 0.52;
      ctx.strokeRect(pad, H / 2 - boxH / 2, boxW, boxH);
      ctx.strokeRect(W - pad - boxW, H / 2 - boxH / 2, boxW, boxH);

      const smallW = pw * 0.05;
      const smallH = ph * 0.24;
      ctx.strokeRect(pad, H / 2 - smallH / 2, smallW, smallH);
      ctx.strokeRect(W - pad - smallW, H / 2 - smallH / 2, smallW, smallH);

      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(pad - 9, H / 2 - ph * 0.09, 9, ph * 0.18);
      ctx.fillRect(W - pad, H / 2 - ph * 0.09, 9, ph * 0.18);

      // Subtle pass line when passing/shooting
      if (s.phase === 'pass' || s.phase === 'box_pass' || s.phase === 'shot') {
        ctx.beginPath();
        ctx.moveTo(pad + s.passFrom.x * pw, pad + s.passFrom.y * ph);
        ctx.lineTo(pad + s.ball.x * pw, pad + s.ball.y * ph);
        ctx.strokeStyle =
          s.phase === 'shot' ? 'rgba(251,191,36,0.45)' : 'rgba(255,255,255,0.22)';
        ctx.lineWidth = s.phase === 'shot' ? 2.5 : 1.5;
        ctx.stroke();
      }

      const drawTeam = (
        posArr: { x: number; y: number }[],
        fill: string,
        stroke: string,
        isHome: boolean
      ) => {
        const redCount = isHome ? homeRedCount : awayRedCount;
        const maxDrawIdx = Math.max(1, posArr.length - redCount);
        const isLight = [
          '#FFFFFF',
          '#FFDD00',
          '#FDE100',
          '#FFE114',
          '#FDB913',
          '#FFD100',
          '#FFF200',
          '#FBEE23',
        ].includes(fill.toUpperCase());

        posArr.slice(0, maxDrawIdx).forEach((p, idx) => {
          const px = pad + p.x * pw;
          const py = pad + p.y * ph;
          const isGK = idx === 0;
          const isCarrier =
            s.phase === 'dribble' &&
            ((isHome && s.team === 'home') || (!isHome && s.team === 'away')) &&
            idx === s.carrierIdx;

          if (isCarrier) {
            ctx.beginPath();
            ctx.arc(px, py, 12.5, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(52,211,153,0.75)';
            ctx.lineWidth = 2;
            ctx.stroke();
          }

          ctx.beginPath();
          ctx.arc(px + 1.5, py + 2.5, 8.5, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.fill();

          ctx.beginPath();
          ctx.arc(px, py, 8.5, 0, Math.PI * 2);
          ctx.fillStyle = isGK ? (isHome ? '#eab308' : '#06b6d4') : fill;
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = stroke;
          ctx.stroke();

          ctx.fillStyle = isGK || isLight ? '#0f172a' : '#ffffff';
          ctx.font = 'bold 9px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(idx + 1), px, py + 0.5);
        });
      };

      drawTeam(s.homePos, homeClub.primaryColor, '#ffffff', true);
      drawTeam(s.awayPos, awayFill, '#0f172a', false);

      // Draw ball
      const ballPx = pad + s.ball.x * pw;
      const ballPy = pad + s.ball.y * ph;
      ctx.beginPath();
      ctx.arc(ballPx, ballPy, 8, 0, Math.PI * 2);
      ctx.fillStyle = s.phase === 'shot' ? 'rgba(251,191,36,0.4)' : 'rgba(255,255,255,0.22)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(ballPx, ballPy, 4.8, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#0f172a';
      ctx.stroke();

      if (isPlaying && minute < 90) {
        rafId = requestAnimationFrame(render);
      }
    };

    render();
    return () => cancelAnimationFrame(rafId);
  }, [
    homeClub,
    awayClub,
    awayFill,
    homeBase,
    awayBase,
    minute,
    isPlaying,
    speed,
    activeGoal,
    upcomingGoal,
    activeChance,
    pendingGoal,
    homePossessionPct,
  ]);

  return (
    <div className="relative rounded-2xl overflow-hidden border border-slate-700/80 bg-emerald-950 shadow-xl">
      <canvas ref={canvasRef} width={760} height={410} className="w-full h-auto block" />
      <div className="absolute bottom-2 left-3 right-3 flex items-center justify-between text-[11px] font-semibold pointer-events-none">
        <span className="px-2 py-0.5 rounded bg-slate-950/75 text-slate-200 border border-white/10">
          ← {homeClub.shortName} ({homeClub.tactics.formation})
        </span>
        <span className="px-2 py-0.5 rounded bg-slate-950/75 text-slate-200 border border-white/10">
          {awayClub.shortName} ({awayClub.tactics.formation}) →
        </span>
      </div>
    </div>
  );
};
