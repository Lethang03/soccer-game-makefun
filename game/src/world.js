// The soccer simulation: players, ball, goals, clock, halves and the match result.
// Pure logic — no DOM, no canvas — so the screenshot stager and the playtest driver
// can run it forward exactly like the live game does.
//
// Teams: Ember attacks the right-hand goal, Azure the left-hand one, both halves.
// A goal is scored when the ball crosses a goal line inside the mouth; the walls
// otherwise bounce the ball back in (arcade rules: no throw-ins, no offside).
// Possession: the ball is owned by the player it touches last while slow enough to
// control; an owned ball dribbles just ahead of its owner. A tackle steals it when
// a defender gets close and the owner's tackle cooldown has run out.
import { BALL, FIELD, FORMATION, GOAL, HALF_SECONDS, HALFTIME_SECONDS, GOAL_PAUSE, PITCH, PLAYER, STEP } from './config.js';

export const EVENT_NONE = 0;
export const EVENT_GOAL = 1;
export const EVENT_HALFTIME = 2;
export const EVENT_FULLTIME = 4;
export const EVENT_KICK = 8;
export const EVENT_SAVE = 16;

export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_HALFTIME = 'halftime';
export const PHASE_FULLTIME = 'fulltime';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

function makePlayer(team, slot, index, pitchLeft) {
  const fx = pitchLeft ? slot.x : 1 - slot.x;
  return {
    team,
    role: slot.role,
    num: index + 1,
    x: PITCH.x + fx * PITCH.width,
    y: PITCH.y + slot.y * PITCH.height,
    homeX: PITCH.x + fx * PITCH.width,
    homeY: PITCH.y + slot.y * PITCH.height,
    vx: 0, vy: 0,
    face: team === 'ember' ? 0 : Math.PI,
    tackleAt: -10,
    gkErr: 0, // keeper's positioning error, refreshed while tracking
    gkErrAt: -10,
    controlled: false,
    kickFlash: 0,
  };
}

export function createWorld(random) {
  const state = {
    players: [],
    ball: { x: 0, y: 0, vx: 0, vy: 0, owner: null, lastTouch: null },
    score: { ember: 0, azure: 0 },
    half: 1,
    clock: 0, // seconds played in the current half
    phase: PHASE_PLAY,
    phaseAt: 0, // seconds spent in the current phase
    goalFlash: 0, // seconds left on the GOAL! banner
    lastScorer: null, // 'ember' | 'azure' | null
    goalMessage: '',
    goals: [], // { team, half, clock } in order
    shots: { ember: 0, azure: 0 },
    controlled: null, // the player the human drives (an Ember outfield player)
    kickoffTeam: 'ember',
    time: 0,
  };

  function resetPositions(kickoffTeam) {
    state.players = [];
    for (const team of ['ember', 'azure']) {
      const pitchLeft = team === 'ember';
      FORMATION.forEach((slot, i) => state.players.push(makePlayer(team, slot, i, pitchLeft)));
    }
    const kickers = state.players.filter((p) => p.team === kickoffTeam && p.role === 'FW');
    const kicker = kickers[0];
    kicker.x = FIELD.width / 2 - (kickoffTeam === 'ember' ? 26 : -26);
    kicker.y = FIELD.height / 2;
    kicker.homeX = kicker.x;
    kicker.homeY = kicker.y;
    state.ball.x = FIELD.width / 2;
    state.ball.y = FIELD.height / 2;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.owner = kicker;
    state.ball.lastTouch = kicker;
    state.controlled = state.players.find((p) => p.team === 'ember' && p.role === 'MF');
    state.controlled.controlled = true;
    state.kickoffTeam = kickoffTeam;
  }

  function reset() {
    state.score = { ember: 0, azure: 0 };
    state.half = 1;
    state.clock = 0;
    state.phase = PHASE_PLAY;
    state.phaseAt = 0;
    state.goalFlash = 0;
    state.lastScorer = null;
    state.goalMessage = '';
    state.goals = [];
    state.shots = { ember: 0, azure: 0 };
    state.time = 0;
    resetPositions('ember');
  }

  /** Goal line x for the goal a team attacks (Ember attacks right). */
  function attackGoalX(team) {
    return team === 'ember' ? PITCH.x + PITCH.width : PITCH.x;
  }

  function goalCentreY() {
    return PITCH.y + PITCH.height / 2;
  }

  /** Kick the ball from (x, y) toward (tx, ty) at `speed`. */
  function kickBall(from, tx, ty, speed) {
    const dx = tx - from.x;
    const dy = ty - from.y;
    const d = Math.hypot(dx, dy) || 1;
    state.ball.vx = (dx / d) * speed;
    state.ball.vy = (dy / d) * speed;
    state.ball.owner = null;
    state.ball.x = from.x + (dx / d) * (PLAYER.radius + BALL.radius + 2);
    state.ball.y = from.y + (dy / d) * (PLAYER.radius + BALL.radius + 2);
    from.kickFlash = 0.18;
    from.face = Math.atan2(dy, dx);
  }

  function shoot(player) {
    const gx = attackGoalX(player.team);
    // Aim at the corners as well as the middle: a keeper standing central cannot
    // cover a ball placed 50 px either side of him.
    const gy = goalCentreY() + (random() - 0.5) * GOAL.mouth * 0.75;
    kickBall(player, gx, gy, PLAYER.shootSpeed);
    state.shots[player.team] += 1;
    return EVENT_KICK;
  }

  function pass(player, target) {
    kickBall(player, target.x, target.y, PLAYER.passSpeed);
    return EVENT_KICK;
  }

  /** Best teammate to pass to: the most open one ahead of the passer. */
  function passTarget(player) {
    const ahead = player.team === 'ember' ? 1 : -1;
    let best = null;
    let bestScore = -Infinity;
    for (const mate of state.players) {
      if (mate.team !== player.team || mate === player) continue;
      const forward = (mate.x - player.x) * ahead;
      const open = nearestOpponentDist(mate.x, mate.y);
      const score = forward * 0.6 + open * 1.4 - dist(mate.x, mate.y, player.x, player.y) * 0.25;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  function nearestOpponentDist(x, y) {
    let d = Infinity;
    for (const p of state.players) {
      if (p.team === state.ball.lastTouch?.team) continue;
      d = Math.min(d, dist(x, y, p.x, p.y));
    }
    return d;
  }

  function opponentNear(x, y, team, radius) {
    for (const p of state.players) {
      if (p.team !== team && dist(x, y, p.x, p.y) < radius) return p;
    }
    return null;
  }

  function moveToward(p, tx, ty, speed, dt) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) {
      p.vx *= 0.8;
      p.vy *= 0.8;
      return;
    }
    const want = Math.min(speed, (d / dt) * 0.5);
    p.vx += ((dx / d) * want - p.vx) * Math.min(1, (PLAYER.accel / want) * dt);
    p.vy += ((dy / d) * want - p.vy) * Math.min(1, (PLAYER.accel / want) * dt);
    p.face = Math.atan2(dy, dx);
  }

  function applyVelocity(p, dt) {
    p.x = clamp(p.x + p.vx * dt, PITCH.x - GOAL.depth, PITCH.x + PITCH.width + GOAL.depth);
    p.y = clamp(p.y + p.vy * dt, PITCH.y + 4, PITCH.y + PITCH.height - 4);
    p.kickFlash = Math.max(0, p.kickFlash - dt);
    // Keep players out of the goal nets except the keeper's own line.
    if (p.role !== 'GK') {
      p.x = clamp(p.x, PITCH.x + 2, PITCH.x + PITCH.width - 2);
    }
  }

  /** The AI for one player: chase, support, defend or guard the goal. */
  function aiMove(p, dt) {
    const ball = state.ball;
    const ownGoalX = attackGoalX(p.team === 'ember' ? 'azure' : 'ember');
    const hasBall = ball.owner !== null && ball.owner.team === p.team;
    const ballFree = ball.owner === null;
    const speed = p.role === 'GK' ? PLAYER.gkSpeed : PLAYER.speed * 0.92;

    if (p.role === 'GK') {
      // Track the ball along the goal line with a positioning error that refreshes
      // about once a second — a keeper is never exactly where the shot goes — and
      // rush out when the ball comes close and loose. A fast shot can only be
      // caught dead-on (see stepBall).
      const gx = ownGoalX + (p.team === 'ember' ? -14 : 14);
      if (state.time - p.gkErrAt > 0.9 + random() * 0.4) {
        p.gkErrAt = state.time;
        p.gkErr = (random() - 0.5) * 60;
      }
      const ty = clamp(ball.y + p.gkErr, PITCH.y + 70, PITCH.y + PITCH.height - 70);
      const ballNear = dist(ball.x, ball.y, gx, ty) < 190 && (ballFree || ball.owner?.team !== p.team);
      if (ballNear) moveToward(p, ball.x, ball.y, PLAYER.gkSpeed + 40, dt);
      else moveToward(p, gx, ty, 170, dt);
      return;
    }

    if (ball.owner === p) {
      // With the ball: dribble toward the goal, shoot when in range, pass when pressed.
      const gx = attackGoalX(p.team);
      const gy = goalCentreY();
      const dGoal = dist(p.x, p.y, gx, gy);
      const pressed = opponentNear(p.x, p.y, p.team, 70);
      if (dGoal < 260 && (random() < 0.004 || dGoal < 140)) {
        shoot(p);
        return;
      }
      if (pressed && random() < 0.03) {
        const target = passTarget(p);
        if (target) {
          pass(p, target);
          return;
        }
      }
      // Dribble: veer around the nearest defender, otherwise straight at goal.
      const defender = opponentNear(p.x, p.y, p.team, 90);
      let tx = gx;
      let ty = gy;
      if (defender) {
        ty = gy + (p.y < defender.y ? -120 : 120);
        tx = p.x + (p.team === 'ember' ? 160 : -160);
      }
      moveToward(p, tx, ty, speed, dt);
      return;
    }

    if (hasBall || ballFree) {
      // Nearest outfield player chases the ball; the rest hold a shifted shape.
      const chasers = state.players
        .filter((q) => q.team === p.team && q.role !== 'GK')
        .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
      const chaseCount = hasBall ? 1 : 2;
      if (chasers.indexOf(p) < chaseCount) {
        moveToward(p, ball.x, ball.y, speed, dt);
        return;
      }
      const shift = (ball.x - FIELD.width / 2) * 0.25;
      moveToward(p, p.homeX + shift, p.homeY + (ball.y - FIELD.height / 2) * 0.2, speed * 0.8, dt);
      return;
    }

    // Defending: nearest presses the ball carrier, the rest drop toward their goal.
    const carrier = ball.owner;
    const defenders = state.players
      .filter((q) => q.team === p.team && q.role !== 'GK')
      .sort((a, b) => dist(a.x, a.y, carrier.x, carrier.y) - dist(b.x, b.y, carrier.x, carrier.y));
    if (defenders.indexOf(p) === 0) {
      moveToward(p, carrier.x, carrier.y, speed, dt);
    } else {
      const gx = ownGoalX + (p.team === 'ember' ? 120 : -120);
      moveToward(p, (p.homeX + gx) / 2, p.homeY + (ball.y - FIELD.height / 2) * 0.25, speed * 0.8, dt);
    }
  }

  /** Human input for the controlled player. `move` is {x, y} in -1..1; `shoot`, `pass`, `aim` are one-shots. */
  function humanMove(p, input, dt) {
    const speed = PLAYER.speed;
    const mx = input.move.x;
    const my = input.move.y;
    const mag = Math.hypot(mx, my);
    if (mag > 0.05) {
      const nx = mx / Math.max(1, mag);
      const ny = my / Math.max(1, mag);
      p.vx += (nx * speed - p.vx) * Math.min(1, 12 * dt);
      p.vy += (ny * speed - p.vy) * Math.min(1, 12 * dt);
      p.face = Math.atan2(ny, nx);
    } else {
      p.vx *= 0.86;
      p.vy *= 0.86;
    }
    const ball = state.ball;
    if (input.shoot) {
      if (ball.owner === p) {
        if (input.aim) shootAt(p, input.aim.x, input.aim.y);
        else shoot(p);
        return EVENT_KICK;
      }
      // Tackle lunge at a nearby ball carrier.
      if (ball.owner && ball.owner.team !== p.team && dist(p.x, p.y, ball.owner.x, ball.owner.y) < 70) {
        p.vx += ((ball.owner.x - p.x) / 70) * 260;
        p.vy += ((ball.owner.y - p.y) / 70) * 260;
      }
    }
    if (input.pass && ball.owner === p) {
      if (input.aim) {
        // Clicked point: pass toward it (or shoot if it is near the goal).
        const gx = attackGoalX(p.team);
        if (dist(input.aim.x, input.aim.y, gx, goalCentreY()) < 90) shootAt(p, input.aim.x, input.aim.y);
        else kickBall(p, input.aim.x, input.aim.y, PLAYER.passSpeed);
      } else {
        const target = passTarget(p);
        if (target) pass(p, target);
      }
      return EVENT_KICK;
    }
    return EVENT_NONE;
  }

  function shootAt(player, tx, ty) {
    kickBall(player, tx, ty, PLAYER.shootSpeed);
    state.shots[player.team] += 1;
    return EVENT_KICK;
  }

  function stealCheck(dt) {
    const ball = state.ball;
    if (!ball.owner) return;
    for (const p of state.players) {
      if (p.team === ball.owner.team) continue;
      if (state.time - p.tackleAt < PLAYER.tackleCooldown) continue;
      if (dist(p.x, p.y, ball.owner.x, ball.owner.y) < PLAYER.tackleRadius) {
        p.tackleAt = state.time;
        ball.owner = p;
        ball.lastTouch = p;
        ball.vx = p.vx * 0.4;
        ball.vy = p.vy * 0.4;
        // A steal can switch the human's player to the new carrier's teammate.
        if (p.team === 'ember' && p.role !== 'GK') switchControl(p);
        return;
      }
    }
  }

  function switchControl(to) {
    if (state.controlled) state.controlled.controlled = false;
    state.controlled = to;
    to.controlled = true;
  }

  /** Cycle the human's player to the next Ember outfield player. */
  function cycleControl() {
    const outfield = state.players.filter((p) => p.team === 'ember' && p.role !== 'GK');
    const i = outfield.indexOf(state.controlled);
    switchControl(outfield[(i + 1) % outfield.length]);
  }

  function stepBall(dt) {
    const ball = state.ball;
    if (ball.owner) {
      // Dribble: the ball rides just ahead of its owner.
      const o = ball.owner;
      ball.x = o.x + Math.cos(o.face) * PLAYER.dribbleGap;
      ball.y = o.y + Math.sin(o.face) * PLAYER.dribbleGap;
      ball.vx = o.vx;
      ball.vy = o.vy;
      return;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.vx *= BALL.friction;
    ball.vy *= BALL.friction;
    if (Math.hypot(ball.vx, ball.vy) < BALL.stopSpeed) {
      ball.vx = 0;
      ball.vy = 0;
    }
    // Walls bounce, except the goal mouths, which are open.
    const cy = PITCH.y + PITCH.height / 2;
    const inMouth = Math.abs(ball.y - cy) < GOAL.mouth / 2;
    if (!inMouth) {
      if (ball.x < PITCH.x + BALL.radius) {
        ball.x = PITCH.x + BALL.radius;
        ball.vx = Math.abs(ball.vx) * BALL.wallBounce;
      }
      if (ball.x > PITCH.x + PITCH.width - BALL.radius) {
        ball.x = PITCH.x + PITCH.width - BALL.radius;
        ball.vx = -Math.abs(ball.vx) * BALL.wallBounce;
      }
    }
    if (ball.y < PITCH.y + BALL.radius) {
      ball.y = PITCH.y + BALL.radius;
      ball.vy = Math.abs(ball.vy) * BALL.wallBounce;
    }
    if (ball.y > PITCH.y + PITCH.height - BALL.radius) {
      ball.y = PITCH.y + PITCH.height - BALL.radius;
      ball.vy = -Math.abs(ball.vy) * BALL.wallBounce;
    }
    // A loose ball is picked up by the first player who reaches it. A shot faster
    // than 450 px/s can only be caught near-dead-on by the keeper (within 20 px) —
    // a keeper standing a step off his line cannot smother a hard shot, but a shot
    // straight at him is his to take.
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    for (const p of state.players) {
      const d = dist(p.x, p.y, ball.x, ball.y);
      const reach = ballSpeed > 450 && p.role === 'GK' ? 20 : PLAYER.radius + BALL.radius + 2;
      if (d < reach) {
        ball.owner = p;
        ball.lastTouch = p;
        if (p.team === 'ember' && p.role !== 'GK') switchControl(p);
        break;
      }
    }
  }

  function checkGoal() {
    const ball = state.ball;
    if (ball.owner) return EVENT_NONE;
    const cy = PITCH.y + PITCH.height / 2;
    if (Math.abs(ball.y - cy) > GOAL.mouth / 2 - BALL.radius) return EVENT_NONE;
    if (ball.x < PITCH.x - GOAL.depth) {
      // The left goal is Ember's: a ball crossing its line was put there by Azure.
      return scoreGoal('azure');
    }
    if (ball.x > PITCH.x + PITCH.width + GOAL.depth) {
      // The right goal is Azure's: a ball crossing its line was put there by Ember.
      return scoreGoal('ember');
    }
    return EVENT_NONE;
  }

  function scoreGoal(team) {
    state.score[team] += 1;
    state.lastScorer = team;
    state.goals.push({ team, half: state.half, clock: Math.round(state.clock) });
    state.goalMessage = team === 'ember' ? 'GOAL! Ember score!' : 'GOAL! Azure score!';
    state.goalFlash = GOAL_PAUSE;
    state.phase = PHASE_GOAL;
    state.phaseAt = 0;
    // Park the ball visibly inside the net it just entered.
    state.ball.x = team === 'ember'
      ? PITCH.x + PITCH.width + GOAL.depth / 2
      : PITCH.x - GOAL.depth / 2;
    state.ball.y = clamp(state.ball.y, PITCH.y + PITCH.height / 2 - GOAL.mouth / 2 + 12, PITCH.y + PITCH.height / 2 + GOAL.mouth / 2 - 12);
    state.ball.vx = 0;
    state.ball.vy = 0;
    return EVENT_GOAL;
  }

  function endHalf() {
    if (state.half === 1) {
      state.half = 2;
      state.clock = 0;
      state.phase = PHASE_HALFTIME;
      state.phaseAt = 0;
      resetPositions(state.kickoffTeam === 'ember' ? 'azure' : 'ember');
      return EVENT_HALFTIME;
    }
    state.phase = PHASE_FULLTIME;
    state.phaseAt = 0;
    return EVENT_FULLTIME;
  }

  function resultText() {
    const { ember, azure } = state.score;
    if (ember > azure) return 'Ember win the Ember Cup!';
    if (azure > ember) return 'Azure win the Ember Cup!';
    return 'A draw — honours shared!';
  }

  function step(dt, input, autopilot) {
    state.time += dt;
    let events = EVENT_NONE;
    if (state.phase === PHASE_FULLTIME) return events;
    if (state.phase === PHASE_GOAL) {
      state.phaseAt += dt;
      state.goalFlash = Math.max(0, state.goalFlash - dt);
      if (state.phaseAt >= GOAL_PAUSE) {
        state.phase = PHASE_PLAY;
        state.phaseAt = 0;
        resetPositions(state.lastScorer === 'ember' ? 'azure' : 'ember');
      }
      return events;
    }
    if (state.phase === PHASE_HALFTIME) {
      state.phaseAt += dt;
      if (state.phaseAt >= HALFTIME_SECONDS) {
        state.phase = PHASE_PLAY;
        state.phaseAt = 0;
      }
      return events;
    }

    // Play phase: the clock runs, players move, the ball moves, goals happen.
    state.clock += dt;
    state.phaseAt += dt;
    for (const p of state.players) {
      if (p === state.controlled && !autopilot) {
        events |= humanMove(p, input, dt);
      } else {
        aiMove(p, dt);
      }
      applyVelocity(p, dt);
    }
    // Keep players from standing on top of each other (a chase ends in a tussle,
    // not in one player hidden exactly under another).
    for (let i = 0; i < state.players.length; i += 1) {
      for (let j = i + 1; j < state.players.length; j += 1) {
        const a = state.players[i];
        const b = state.players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = PLAYER.radius * 2 - 2;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
    stealCheck(dt);
    stepBall(dt);
    events |= checkGoal();
    if (state.phase === PHASE_PLAY && state.clock >= HALF_SECONDS) {
      events |= endHalf();
    }
    return events;
  }

  reset();

  return {
    state,
    reset,
    step,
    cycleControl,
    shoot,
    resultText,
    goalCentreY,
    attackGoalX,
    // Debug hooks the playtest driver uses (shortening the clock, placing the ball).
    debugSetClock(seconds) {
      state.clock = seconds;
    },
    debugPlaceBall(x, y) {
      state.ball.owner = null;
      state.ball.x = x;
      state.ball.y = y;
      state.ball.vx = 0;
      state.ball.vy = 0;
    },
    debugGiveBall() {
      const c = state.controlled;
      state.ball.owner = c;
      state.ball.lastTouch = c;
      state.ball.x = c.x + Math.cos(c.face) * PLAYER.dribbleGap;
      state.ball.y = c.y + Math.sin(c.face) * PLAYER.dribbleGap;
      state.ball.vx = 0;
      state.ball.vy = 0;
    },
    debugTeleportControlled(x, y) {
      const c = state.controlled;
      c.x = x;
      c.y = y;
      c.vx = 0;
      c.vy = 0;
    },
  };
}

export { STEP };
