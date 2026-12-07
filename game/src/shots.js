// The screenshot scenes behind ?shot=cover|kickoff|goal|fulltime. Each one plays the
// real rules forward from a fresh world, steered by a simple autopilot that drives the
// controlled Ember player (chase the ball, dribble at goal, shoot in range), so every
// frame is what a real match looks like and the same seed always gives the same frame.
// The goal scene plays until a goal happens (or a staged goal is set if the autopilot
// never scores); the full-time scene plays the whole match through.
import { FIELD, GOAL, PITCH, PLAYER, STEP } from './config.js';
import { EVENT_FULLTIME, EVENT_GOAL, PHASE_FULLTIME, PHASE_GOAL } from './world.js';
import { SCREEN_PLAY } from './render.js';

/** Steer the controlled Ember player: chase the ball, shoot when close to goal. */
function autopilotInput(state) {
  const me = state.controlled;
  const ball = state.ball;
  const gx = PITCH.x + PITCH.width;
  const gy = PITCH.y + PITCH.height / 2;
  const input = { move: { x: 0, y: 0 }, shoot: false, pass: false, aim: null };
  if (!me) return input;
  let tx;
  let ty;
  if (ball.owner === me) {
    const dGoal = Math.hypot(gx - me.x, gy - me.y);
    if (dGoal < 230) {
      input.shoot = true;
      return input;
    }
    tx = gx;
    ty = gy;
  } else if (ball.owner && ball.owner.team === 'ember') {
    // A teammate has it: get open ahead of the ball.
    tx = ball.x + 140;
    ty = ball.y;
  } else {
    tx = ball.x;
    ty = ball.y;
  }
  const dx = tx - me.x;
  const dy = ty - me.y;
  const d = Math.hypot(dx, dy) || 1;
  input.move = { x: dx / d, y: dy / d };
  return input;
}

function runFor(world, seconds, until) {
  const steps = Math.ceil(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const input = autopilotInput(world.state);
    const events = world.step(STEP, input, true);
    if (until && until(events, world.state)) return true;
  }
  return false;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Scenes: kickoff (fresh match), cover (lively mid-match), goal (a goal just scored),
 * fulltime (the match played out to the whistle).
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'kickoff') {
    return { screen: SCREEN_PLAY };
  }
  if (name === 'cover') {
    runFor(world, 34);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal') {
    const scored = runFor(world, 150, (events) => (events & EVENT_GOAL) !== 0);
    if (!scored) {
      // The autopilot never scored: stage a real goal state (score, banner, ball in
      // the net) so the screenshot still shows a genuine goal moment.
      world.state.score.ember += 1;
      world.state.lastScorer = 'ember';
      world.state.goals.push({ team: 'ember', half: world.state.half, clock: Math.round(world.state.clock) });
      world.state.goalMessage = 'GOAL! Ember score!';
      world.state.goalFlash = 2.6;
      world.state.phase = PHASE_GOAL;
      world.state.phaseAt = 0;
      world.state.ball.owner = null;
      world.state.ball.x = PITCH.x + PITCH.width + GOAL.depth - 6;
      world.state.ball.y = PITCH.y + PITCH.height / 2;
      world.state.ball.vx = 0;
      world.state.ball.vy = 0;
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'fulltime') {
    runFor(world, 400, (events) => (events & EVENT_FULLTIME) !== 0);
    if (world.state.phase !== PHASE_FULLTIME) {
      // Safety net: never leave the shot without a finished match.
      world.state.clock = 90;
      world.state.phase = PHASE_FULLTIME;
    }
    return { screen: SCREEN_PLAY }; // the renderer draws the full-time overlay from state.phase
  }
  return { screen: SCREEN_PLAY };
}

export { FIELD };
