// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between title, play and paused; half-time and full-time are
// phases the world itself reports.
//
// ?seed=N fixes the match. ?shot=cover|kickoff|goal|fulltime (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for
// a screenshot. window.__soccer is the playtest hook: state(), screen(), start(),
// setClock() and placeBall().
import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL, EVENT_HALFTIME, EVENT_KICK, PHASE_FULLTIME } from './world.js';
import { ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT, ACTION_SWITCH, createInput } from './input.js';
import { createRenderer, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, world.resultText());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  // The action queue is read once per frame and stashed here so both the screen
  // transitions and the simulation step see the same press.
  let pendingActions = 0;
  let pendingAim = null;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Kick off! Ember against Azure. First half.');
  }

  function step() {
    const taken = {
      move: input.move(),
      shoot: Boolean(pendingActions & ACTION_SHOOT),
      pass: Boolean(pendingActions & ACTION_PASS),
      aim: pendingAim,
    };
    if (pendingActions & ACTION_SWITCH) world.cycleControl();
    pendingActions = 0;
    pendingAim = null;
    const events = world.step(STEP, taken, false);
    if (events & EVENT_KICK) audio.kick();
    if (events & EVENT_GOAL) {
      audio.goal();
      audio.whistle();
      announce(`${world.state.goalMessage} Ember ${world.state.score.ember}, Azure ${world.state.score.azure}.`);
    }
    if (events & EVENT_HALFTIME) {
      audio.whistle(true);
      announce(`Half time. Ember ${world.state.score.ember}, Azure ${world.state.score.azure}.`);
    }
    if (events & EVENT_FULLTIME) {
      audio.whistle(true);
      announce(`Full time. Ember ${world.state.score.ember}, Azure ${world.state.score.azure}. ${world.resultText()}`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const taken = input.takeActions();
    pendingActions = taken.flags;
    pendingAim = taken.aim;
    if (pendingActions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
      pendingActions &= ~ACTION_MUTE;
    }
    if ((pendingActions & ACTION_PAUSE) && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      pendingActions = 0;
    } else if ((pendingActions & ACTION_PAUSE) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
      pendingActions = 0;
    } else if (screen === SCREEN_TITLE && (pendingActions & (ACTION_SHOOT | ACTION_PASS))) {
      startGame();
      pendingActions = 0;
    } else if (screen === SCREEN_PAUSED && (pendingActions & (ACTION_SHOOT | ACTION_PASS))) {
      screen = SCREEN_PLAY;
      announce('Playing.');
      pendingActions = 0;
    } else if (world.state.phase === PHASE_FULLTIME && screen === SCREEN_PLAY && (pendingActions & (ACTION_SHOOT | ACTION_PASS))) {
      startGame();
      pendingActions = 0;
    }
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
        if (screen !== SCREEN_PLAY) break;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, world.resultText());
  }

  // R restarts from the full-time screen (handled here so it never leaks into play).
  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyR' && world.state.phase === PHASE_FULLTIME && screen === SCREEN_PLAY) {
      startGame();
    }
  });

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // Playtest hook: read the state, shorten the clock, place the ball, start a match.
  window.__soccer = {
    state() {
      const s = world.state;
      return {
        phase: s.phase,
        half: s.half,
        clock: s.clock,
        score: { ...s.score },
        goals: s.goals.map((g) => ({ ...g })),
        shots: { ...s.shots },
        ball: { x: s.ball.x, y: s.ball.y, owner: s.ball.owner ? `${s.ball.owner.team}#${s.ball.owner.num}` : null },
        controlled: s.controlled ? { team: s.controlled.team, num: s.controlled.num, x: s.controlled.x, y: s.controlled.y } : null,
        players: s.players.length,
        result: world.resultText(),
      };
    },
    screen() {
      return screen;
    },
    start() {
      startGame();
    },
    setClock(seconds) {
      world.debugSetClock(seconds);
    },
    placeBall(x, y) {
      world.debugPlaceBall(x, y);
    },
    giveBall() {
      world.debugGiveBall();
    },
    teleportControlled(x, y) {
      world.debugTeleportControlled(x, y);
    },
  };

  announce('Ember Cup. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
