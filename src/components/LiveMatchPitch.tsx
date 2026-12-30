import React, { useEffect, useRef } from 'react';
import { Club, Formation, MatchEvent } from '../types/game';

interface LiveMatchPitchProps {
  homeClub: Club;
  awayClub: Club;
  minute: number; // 0 to 90
  half?: 1 | 2;
  isMatchEnded?: boolean;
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

interface GoalStep {
  kind: 'dribble' | 'pass' | 'shoot';
  actorIdx: number;
  targetIdx?: number;
  /** Where the ball carrier dribbles to, or where the pass receiver runs to */
  toX: number;
  toY: number;
  /** Optional runner who sprints into position during this step */
  runnerIdx?: number;
  runnerX?: number;
  runnerY?: number;
}

function buildGoalPlaybook(
  teamArr: { x: number; y: number }[],
  ball: { x: number; y: number },
  dir: number,
  activeCount: number = 11
): { startCarrier: number; steps: GoalStep[] } {
  // Helper: convert attacking-distance-from-own-goal (0..1) to actual pitch X based on attack direction
  const ax = (dist: number) => (dir > 0 ? dist : 1 - dist);
  // Randomize flank (+1 = bottom/right flank, -1 = top/left flank)
  const flank = Math.random() < 0.5 ? 1 : -1;
  const wingY = flank > 0 ? 0.84 + Math.random() * 0.06 : 0.1 + Math.random() * 0.06;
  const oppWingY = 1 - wingY;
  const maxIdx = Math.max(7, Math.min(teamArr.length, activeCount));

  // Pick closest ACTIVE (non-sent-off) outfield player to start the move naturally from current ball location
  let startCarrier = Math.min(6, maxIdx - 1);
  let bestD = 999;
  for (let idx = 4; idx < maxIdx; idx++) {
    const p = teamArr[idx];
    if (!p) continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bestD) {
      bestD = d;
      startCarrier = idx;
    }
  }

  const pickOther = (preferred: number[], exclude: number[]) =>
    preferred.find((i) => i < maxIdx && !exclude.includes(i) && teamArr[i]) ??
    [5, 6, 7, 8, 9, 10, 4, 3].find((i) => i < maxIdx && !exclude.includes(i)) ??
    Math.min(6, maxIdx - 1);

  // Weighted variety: 6 distinct realistic football goal patterns!
  const roll = Math.random();

  if (roll < 0.24) {
    // 1. WING CUTBACK: Switch wide -> winger drives to byline -> low cutback to penalty spot -> finish!
    const winger = pickOther(flank > 0 ? [10, 8, 4] : [8, 10, 1], [startCarrier]);
    const finisher = pickOther([9, 7, 10], [startCarrier, winger]);
    const cutbackY = 0.44 + Math.random() * 0.12;
    return {
      startCarrier,
      steps: [
        {
          kind: 'pass',
          actorIdx: startCarrier,
          targetIdx: winger,
          toX: ax(0.68),
          toY: wingY,
          runnerIdx: finisher,
          runnerX: ax(0.76),
          runnerY: 0.5,
        },
        {
          kind: 'dribble',
          actorIdx: winger,
          toX: ax(0.9),
          toY: flank > 0 ? 0.8 : 0.2,
          runnerIdx: finisher,
          runnerX: ax(0.86),
          runnerY: cutbackY,
        },
        {
          kind: 'pass',
          actorIdx: winger,
          targetIdx: finisher,
          toX: ax(0.86),
          toY: cutbackY,
        },
        {
          kind: 'shoot',
          actorIdx: finisher,
          toX: ax(0.99),
          toY: 0.44 + Math.random() * 0.12,
        },
      ],
    };
  }

  if (roll < 0.46) {
    // 2. CENTRAL THROUGH-BALL: Midfield carry -> splitting vertical pass between CBs -> striker 1-on-1 in box!
    const creator = pickOther([7, 6, 8], [startCarrier]);
    const striker = pickOther([9, 10], [startCarrier, creator]);
    const laneY = 0.4 + Math.random() * 0.2;
    return {
      startCarrier,
      steps: [
        {
          kind: 'pass',
          actorIdx: startCarrier,
          targetIdx: creator,
          toX: ax(0.66),
          toY: 0.45 + (Math.random() - 0.5) * 0.18,
          runnerIdx: striker,
          runnerX: ax(0.78),
          runnerY: laneY,
        },
        {
          kind: 'dribble',
          actorIdx: creator,
          toX: ax(0.74),
          toY: 0.5 + (Math.random() - 0.5) * 0.16,
          runnerIdx: striker,
          runnerX: ax(0.89),
          runnerY: laneY,
        },
        {
          kind: 'pass',
          actorIdx: creator,
          targetIdx: striker,
          toX: ax(0.89),
          toY: laneY,
        },
        {
          kind: 'shoot',
          actorIdx: striker,
          toX: ax(0.99),
          toY: laneY > 0.5 ? 0.45 : 0.55,
        },
      ],
    };
  }

  if (roll < 0.65) {
    // 3. FAR-POST CROSS & HEADER: Drive down one flank -> whip diagonal cross to far post -> opposite winger/ST scores!
    const crosser = pickOther(flank > 0 ? [10, 4, 7] : [8, 1, 5], [startCarrier]);
    const farPost = pickOther([9, 8, 10], [startCarrier, crosser]);
    const farY = flank > 0 ? 0.36 + Math.random() * 0.08 : 0.56 + Math.random() * 0.08;
    return {
      startCarrier,
      steps: [
        {
          kind: 'pass',
          actorIdx: startCarrier,
          targetIdx: crosser,
          toX: ax(0.74),
          toY: wingY,
          runnerIdx: farPost,
          runnerX: ax(0.8),
          runnerY: oppWingY * 0.5 + 0.25,
        },
        {
          kind: 'dribble',
          actorIdx: crosser,
          toX: ax(0.86),
          toY: wingY,
          runnerIdx: farPost,
          runnerX: ax(0.9),
          runnerY: farY,
        },
        {
          kind: 'pass',
          actorIdx: crosser,
          targetIdx: farPost,
          toX: ax(0.9),
          toY: farY,
        },
        {
          kind: 'shoot',
          actorIdx: farPost,
          toX: ax(0.99),
          toY: flank > 0 ? 0.46 : 0.54,
        },
      ],
    };
  }

  if (roll < 0.8) {
    // 4. QUICK 1-2 WALL PASS: Striker drops to edge of D -> lays off to CAM -> sprints into box -> return pass -> finish!
    const striker = pickOther([9, 10], [startCarrier]);
    const cam = pickOther([7, 8, 6], [startCarrier, striker]);
    const wallY = 0.42 + Math.random() * 0.16;
    const camY = wallY > 0.5 ? wallY - 0.14 : wallY + 0.14;
    return {
      startCarrier,
      steps: [
        {
          kind: 'pass',
          actorIdx: startCarrier,
          targetIdx: striker,
          toX: ax(0.76),
          toY: wallY,
          runnerIdx: cam,
          runnerX: ax(0.78),
          runnerY: camY,
        },
        {
          kind: 'pass',
          actorIdx: striker,
          targetIdx: cam,
          toX: ax(0.79),
          toY: camY,
          runnerIdx: striker,
          runnerX: ax(0.89),
          runnerY: wallY,
        },
        {
          kind: 'pass',
          actorIdx: cam,
          targetIdx: striker,
          toX: ax(0.89),
          toY: wallY,
        },
        {
          kind: 'shoot',
          actorIdx: striker,
          toX: ax(0.99),
          toY: 0.45 + Math.random() * 0.1,
        },
      ],
    };
  }

  if (roll < 0.91) {
    // 5. COUNTER-ATTACK SOLO RUN: Quick forward outlet -> striker drives all the way into the box -> 1-on-1 finish!
    const runner = pickOther([9, 10, 8], [startCarrier]);
    const breakY = 0.34 + Math.random() * 0.32;
    const finishY = 0.44 + Math.random() * 0.12;
    return {
      startCarrier,
      steps: [
        {
          kind: 'pass',
          actorIdx: startCarrier,
          targetIdx: runner,
          toX: ax(0.64),
          toY: breakY,
        },
        {
          kind: 'dribble',
          actorIdx: runner,
          toX: ax(0.88),
          toY: finishY,
        },
        {
          kind: 'shoot',
          actorIdx: runner,
          toX: ax(0.99),
          toY: finishY > 0.5 ? 0.45 : 0.55,
        },
      ],
    };
  }

  // 6. EDGE-OF-BOX CURLER (~9% of goals): Cut inside from half-space to the D -> bend into far corner!
  const shooter = pickOther([7, 8, 10], [startCarrier]);
  const cutY = flank > 0 ? 0.64 : 0.36;
  return {
    startCarrier,
    steps: [
      {
        kind: 'pass',
        actorIdx: startCarrier,
        targetIdx: shooter,
        toX: ax(0.71),
        toY: flank > 0 ? 0.76 : 0.24,
      },
      {
        kind: 'dribble',
        actorIdx: shooter,
        toX: ax(0.81),
        toY: cutY,
      },
      {
        kind: 'shoot',
        actorIdx: shooter,
        toX: ax(0.99),
        toY: flank > 0 ? 0.45 : 0.55,
      },
    ],
  };
}

interface SimState {
  phase: 'kickoff' | 'dribble' | 'pass' | 'goal_script' | 'box_pass' | 'shot' | 'goal_celebration';
  team: 'home' | 'away';
  carrierIdx: number;
  targetIdx: number;
  timer: number; // ticks spent in current phase
  passFrom: { x: number; y: number };
  passTo: { x: number; y: number };
  ball: { x: number; y: number };
  homePos: { x: number; y: number }[];
  awayPos: { x: number; y: number }[];
  lastHandledGoalKey: string;
  lastHandledChanceMinute: number;
  shotWillScore: boolean;
  shotCooldown: number;
  activeGoalEvent: MatchEvent | null;
  goalSteps: GoalStep[];
  goalStepIdx: number;
  stepPassStarted: boolean;
}

export const LiveMatchPitch: React.FC<LiveMatchPitchProps> = ({
  homeClub,
  awayClub,
  minute,
  half,
  isMatchEnded = false,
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

  const isSecondHalf = half ? half === 2 : minute > 45;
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

  // Swap ends cleanly for 2nd Half (Home on RIGHT attacking left, Away on LEFT attacking right)!
  const homeBase = isSecondHalf
    ? rawHomeBase.map(([x, y]) => [1 - x, 1 - y] as [number, number])
    : rawHomeBase;
  const awayBase = isSecondHalf
    ? rawAwayBase
    : rawAwayBase.map(([x, y]) => [1 - x, 1 - y] as [number, number]);

  const simRef = useRef<SimState>({
    phase: 'kickoff',
    team: isSecondHalf ? 'away' : 'home',
    carrierIdx: 9,
    targetIdx: 6,
    timer: 0,
    passFrom: { x: 0.5, y: 0.5 },
    passTo: { x: 0.4, y: 0.5 },
    ball: { x: 0.5, y: 0.5 },
    homePos: homeBase.map(([x, y]) => ({ x, y })),
    awayPos: awayBase.map(([x, y]) => ({ x, y })),
    lastHandledGoalKey: '',
    lastHandledChanceMinute: -1,
    shotWillScore: false,
    shotCooldown: 0,
    activeGoalEvent: null,
    goalSteps: [],
    goalStepIdx: 0,
    stepPassStarted: false,
  });

  // Synchronously snap teams to correct kickoff sides BEFORE any frame paints on match start OR 2nd-half start!
  const kickoffKey = `${homeClub.id}_${awayClub.id}_${isSecondHalf ? 'h2' : 'h1'}_${minute === 0 ? 'm0' : 'run'}`;
  const prevKickoffKeyRef = useRef<string>(kickoffKey);
  if (prevKickoffKeyRef.current !== kickoffKey) {
    const prevKey = prevKickoffKeyRef.current;
    prevKickoffKeyRef.current = kickoffKey;
    const isNewMatch =
      minute === 0 || !prevKey.startsWith(`${homeClub.id}_${awayClub.id}_`);
    const enteredSecondHalf = isSecondHalf && !prevKey.includes('_h2_');
    if (isNewMatch || enteredSecondHalf) {
      // In BOTH halves, the kicking-off team occupies the LEFT half (x < 0.5) and passes back to x = 0.4!
      simRef.current = {
        ...simRef.current,
        phase: 'kickoff',
        team: isSecondHalf ? 'away' : 'home',
        carrierIdx: 9,
        targetIdx: 6,
        timer: 0,
        passFrom: { x: 0.5, y: 0.5 },
        passTo: { x: 0.4, y: 0.5 },
        ball: { x: 0.5, y: 0.5 },
        homePos: homeBase.map(([x, y]) => ({ x, y })),
        awayPos: awayBase.map(([x, y]) => ({ x, y })),
        activeGoalEvent: null,
        goalSteps: [],
        goalStepIdx: 0,
        stepPassStarted: false,
        ...(isNewMatch ? { lastHandledGoalKey: '', lastHandledChanceMinute: -1 } : {}),
      };
    }
  }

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

      const activeCountFor = (t: 'home' | 'away') =>
        Math.max(7, 11 - (t === 'home' ? homeRedCount : awayRedCount));

      if (isPlaying && (minute > 0 || isSecondHalf) && !isMatchEnded) {
        s.timer += 1 * stepMult;
        if (s.shotCooldown > 0) s.shotCooldown = Math.max(0, s.shotCooldown - stepMult);
        // Never allow a sent-off player index to remain carrier or target!
        const curMax = activeCountFor(s.team);
        if (s.carrierIdx >= curMax) s.carrierIdx = curMax - 1;
        if (s.targetIdx >= curMax) s.targetIdx = curMax - 1;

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

        // Trigger varied multi-step goal build-up (6 distinct patterns, NO teleporting, real box finishes!)
        const goalToPlay = pendingGoal ?? activeGoal;
        const goalKey = goalToPlay
          ? `${goalToPlay.minute}_${goalToPlay.addedMinute ?? 0}_${goalToPlay.clubId}_${goalToPlay.playerName ?? ''}`
          : '';
        if (goalToPlay && s.lastHandledGoalKey !== goalKey) {
          s.lastHandledGoalKey = goalKey;
          s.activeGoalEvent = goalToPlay;
          const scoringTeam: 'home' | 'away' =
            goalToPlay.clubId === homeClub.id ? 'home' : 'away';
          const scoreDir = scoringTeam === 'home' ? homeDir : awayDir;
          s.team = scoringTeam;
          const teamArrG = scoringTeam === 'home' ? s.homePos : s.awayPos;
          const playbook = buildGoalPlaybook(
            teamArrG,
            s.ball,
            scoreDir,
            activeCountFor(scoringTeam)
          );
          s.carrierIdx = playbook.startCarrier;
          s.goalSteps = playbook.steps;
          s.goalStepIdx = 0;
          s.stepPassStarted = false;
          s.shotWillScore = true;
          s.phase = 'goal_script';
          s.timer = 0;
        } else if (
          !pendingGoal &&
          activeChance &&
          s.lastHandledChanceMinute !== activeChance.minute &&
          s.phase !== 'shot' &&
          s.phase !== 'goal_script' &&
          s.phase !== 'box_pass' &&
          s.phase !== 'goal_celebration'
        ) {
          // Run the EXACT SAME 6 attacking patterns for non-scoring chances so the viewer never knows if it's a goal!
          s.lastHandledChanceMinute = activeChance.minute;
          const attTeam: 'home' | 'away' =
            activeChance.clubId === homeClub.id ? 'home' : 'away';
          const chanceDir = attTeam === 'home' ? homeDir : awayDir;
          s.team = attTeam;
          const teamArrC = attTeam === 'home' ? s.homePos : s.awayPos;
          const playbook = buildGoalPlaybook(
            teamArrC,
            s.ball,
            chanceDir,
            activeCountFor(attTeam)
          );
          s.carrierIdx = playbook.startCarrier;
          s.goalSteps = playbook.steps;
          s.goalStepIdx = 0;
          s.stepPassStarted = false;
          s.shotWillScore = false;
          s.shotCooldown = 140;
          s.phase = 'goal_script';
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
            // Outfield player dribbles forward at natural match speed (identical to attacking plays!)
            carrier.x = Math.max(0.08, Math.min(0.92, carrier.x + dir * 0.0038 * stepMult));
            s.ball.x += (carrier.x + dir * 0.012 - s.ball.x) * 0.35;
            s.ball.y += (carrier.y - s.ball.y) * 0.35;

            const inShootingRange = dir > 0 ? carrier.x >= 0.8 : carrier.x <= 0.2;
            const inOwnBox = dir > 0 ? carrier.x <= 0.26 : carrier.x >= 0.74;

            if (inOwnBox && isDef && s.timer > 12) {
              // Defender under pressure clears or plays cleanly up the pitch into midfield!
              const clearTargets = [5, 6, 7, 8, 9].filter((i) => i < activeCountFor(s.team));
              const nextIdx = clearTargets[Math.floor(Math.random() * clearTargets.length)] ?? 5;
              s.targetIdx = nextIdx;
              s.passFrom = { x: s.ball.x, y: s.ball.y };
              s.passTo = { x: teamArr[nextIdx].x, y: teamArr[nextIdx].y };
              s.phase = 'pass';
              s.timer = 0;
            } else if (
              !isDef &&
              s.shotCooldown <= 0 &&
              s.timer > 24 &&
              Math.random() < 0.26
            ) {
              // Organically launch one of the 6 attacking patterns during open play (non-scoring chance!)
              const playbook = buildGoalPlaybook(teamArr, s.ball, dir, activeCountFor(s.team));
              s.carrierIdx = playbook.startCarrier;
              s.goalSteps = playbook.steps;
              s.goalStepIdx = 0;
              s.stepPassStarted = false;
              s.shotWillScore = false;
              s.shotCooldown = 180;
              s.phase = 'goal_script';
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
                const newMax = activeCountFor(s.team);
                let bestIdx = 5;
                let bestDist = 999;
                newArr.forEach((p, idx) => {
                  if (idx === 0 || idx >= newMax) return;
                  const d = Math.hypot(p.x - s.ball.x, p.y - s.ball.y);
                  if (d < bestDist) {
                    bestDist = d;
                    bestIdx = idx;
                  }
                });
                s.carrierIdx = bestIdx;
                // If won deep by a defender, launch a quick clearance pass up to midfield!
                if (bestIdx <= 4) {
                  const outlets = [5, 6, 7, 8].filter((i) => i < newMax);
                  const outlet = outlets[Math.floor(Math.random() * outlets.length)] ?? 5;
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

                const teamMax = activeCountFor(s.team);
                const filtered = candidates.filter((i) => i < teamMax && i !== s.carrierIdx);
                const nextIdx = filtered[Math.floor(Math.random() * filtered.length)] ?? 5;
                s.targetIdx = nextIdx;
                s.passFrom = { x: s.ball.x, y: s.ball.y };
                s.passTo = { x: teamArr[nextIdx].x, y: teamArr[nextIdx].y };
                s.phase = 'pass';
                s.timer = 0;
              }
            }
          }
        } else if (s.phase === 'goal_script') {
          const step = s.goalSteps[s.goalStepIdx];
          if (!step) {
            s.phase = 'dribble';
            s.timer = 0;
          } else {
            const actor = teamArr[step.actorIdx];
            // Move any supporting runner at natural match speed (no sudden turbo speed-up!)
            if (step.runnerIdx !== undefined && step.runnerX !== undefined && step.runnerY !== undefined) {
              const runner = teamArr[step.runnerIdx];
              if (runner) {
                const dxR = step.runnerX - runner.x;
                const dyR = step.runnerY - runner.y;
                const distR = Math.hypot(dxR, dyR);
                const runSpd = 0.0046 * stepMult;
                if (distR > runSpd) {
                  runner.x += (dxR / distR) * runSpd;
                  runner.y += (dyR / distR) * runSpd;
                } else {
                  runner.x = step.runnerX;
                  runner.y = step.runnerY;
                }
              }
            }

            if (step.kind === 'dribble' && actor) {
              s.carrierIdx = step.actorIdx;
              const dx = step.toX - actor.x;
              const dy = step.toY - actor.y;
              const dist = Math.hypot(dx, dy);
              const spd = 0.0042 * stepMult;
              if (dist > spd) {
                actor.x += (dx / dist) * spd;
                actor.y += (dy / dist) * spd;
              } else {
                actor.x = step.toX;
                actor.y = step.toY;
              }
              const dir = s.team === 'home' ? homeDir : awayDir;
              s.ball.x += (actor.x + dir * 0.013 - s.ball.x) * 0.35;
              s.ball.y += (actor.y - s.ball.y) * 0.35;
              if (dist <= 0.025 || s.timer > 110) {
                s.goalStepIdx++;
                s.stepPassStarted = false;
                s.timer = 0;
              }
            } else if (step.kind === 'pass' && step.targetIdx !== undefined) {
              const recv = teamArr[step.targetIdx];
              // Receiver makes a smooth natural-speed run toward the pass destination
              if (recv) {
                const dxR = step.toX - recv.x;
                const dyR = step.toY - recv.y;
                const distR = Math.hypot(dxR, dyR);
                const rSpd = 0.0048 * stepMult;
                if (distR > rSpd) {
                  recv.x += (dxR / distR) * rSpd;
                  recv.y += (dyR / distR) * rSpd;
                } else {
                  recv.x = step.toX;
                  recv.y = step.toY;
                }
              }
              if (!s.stepPassStarted) {
                s.passFrom = { x: s.ball.x, y: s.ball.y };
                s.passTo = { x: step.toX, y: step.toY };
                s.stepPassStarted = true;
                s.timer = 0;
              }
              const duration = 22;
              const p = Math.min(1, s.timer / duration);
              const ease = 1 - Math.pow(1 - p, 2);
              const destX = recv ? recv.x : step.toX;
              const destY = recv ? recv.y : step.toY;
              s.ball.x = s.passFrom.x + (destX - s.passFrom.x) * ease;
              s.ball.y = s.passFrom.y + (destY - s.passFrom.y) * ease;
              if (p >= 1) {
                // For non-scoring attacks, defenders can intercept the final pass (~28% chance) for realism!
                const isLastPass = s.goalStepIdx === s.goalSteps.length - 2;
                if (!s.shotWillScore && isLastPass && Math.random() < 0.28) {
                  s.team = s.team === 'home' ? 'away' : 'home';
                  s.carrierIdx = 2;
                  s.goalSteps = [];
                  s.goalStepIdx = 0;
                  s.phase = 'dribble';
                  s.timer = 0;
                } else {
                  s.carrierIdx = step.targetIdx;
                  s.goalStepIdx++;
                  s.stepPassStarted = false;
                  s.timer = 0;
                }
              }
            } else if (step.kind === 'shoot' && actor) {
              const dir = s.team === 'home' ? homeDir : awayDir;
              s.carrierIdx = step.actorIdx;
              s.passFrom = { x: actor.x, y: actor.y };
              if (s.shotWillScore) {
                s.passTo = { x: step.toX, y: step.toY };
              } else {
                // Non-scoring shot: either saved by keeper OR flashes just wide of the post!
                const wide = Math.random() < 0.35;
                s.passTo = {
                  x: dir > 0 ? (wide ? 0.98 : 0.94) : wide ? 0.02 : 0.06,
                  y: wide ? (Math.random() < 0.5 ? 0.35 : 0.65) : 0.45 + Math.random() * 0.1,
                };
              }
              s.goalSteps = [];
              s.goalStepIdx = 0;
              s.phase = 'shot';
              s.timer = 0;
            }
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
            // Never let passive tactical drift pull active goal-script actors back toward midfield!
            if (hasBall && s.phase === 'goal_script') {
              const curStep = s.goalSteps[s.goalStepIdx];
              if (
                curStep &&
                (idx === curStep.actorIdx ||
                  idx === curStep.targetIdx ||
                  idx === curStep.runnerIdx)
              ) {
                return;
              }
            }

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

      if (isPlaying && !isMatchEnded) {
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
    isSecondHalf,
    isMatchEnded,
    isPlaying,
    speed,
    activeGoal,
    upcomingGoal,
    activeChance,
    pendingGoal,
    homePossessionPct,
    homeRedCount,
    awayRedCount,
  ]);

  const leftTeam = isSecondHalf ? awayClub : homeClub;
  const rightTeam = isSecondHalf ? homeClub : awayClub;

  return (
    <div className="relative rounded-2xl overflow-hidden border border-slate-700/80 bg-emerald-950 shadow-xl">
      <canvas ref={canvasRef} width={760} height={410} className="w-full h-auto block" />
      <div className="absolute bottom-2 left-3 right-3 flex items-center justify-between text-[11px] font-semibold pointer-events-none">
        <span className="px-2 py-0.5 rounded bg-slate-950/75 text-slate-200 border border-white/10">
          ← {leftTeam.shortName} ({leftTeam.tactics.formation})
        </span>
        <span className="px-2 py-0.5 rounded bg-slate-950/75 text-slate-200 border border-white/10">
          {rightTeam.shortName} ({rightTeam.tactics.formation}) →
        </span>
      </div>
    </div>
  );
};
