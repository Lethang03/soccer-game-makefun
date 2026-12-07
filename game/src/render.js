// Canvas painting: the pitch, the players, the ball, the scoreboard and every screen.
// The play area is a fixed 1280x720 logical field; the canvas is that size and CSS
// scales it to the window, so a screenshot is exactly what a player sees.
import { BALL, FIELD, GOAL, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';

function fmtClock(state) {
  // A 90-second half reads as a 45-minute half: 2 real seconds = 1 match minute.
  const totalMinutes = (state.half - 1) * 45 + state.clock / 2;
  const m = Math.floor(totalMinutes);
  const s = Math.floor((totalMinutes - m) * 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawPitch() {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Stripes.
    const stripes = 12;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.stripeA : PALETTE.stripeB;
      ctx.fillRect(PITCH.x + (i * PITCH.width) / stripes, PITCH.y, PITCH.width / stripes, PITCH.height);
    }
    // Surround boards.
    ctx.fillStyle = PALETTE.board;
    ctx.fillRect(0, PITCH.y - 26, FIELD.width, 26);
    ctx.fillRect(0, PITCH.y + PITCH.height, FIELD.width, 26);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EMBER CUP  •  STADIUM OF LANTERNS', FIELD.width / 2, PITCH.y - 13);
    ctx.fillText('WASD / arrows — move    SPACE — shoot / tackle    X — pass    CLICK — pass or shoot there    TAB — switch player', FIELD.width / 2, PITCH.y + PITCH.height + 13);

    // Lines.
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    ctx.beginPath();
    ctx.moveTo(FIELD.width / 2, PITCH.y);
    ctx.lineTo(FIELD.width / 2, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(FIELD.width / 2, PITCH.y + PITCH.height / 2, 92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(FIELD.width / 2, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes and six-yard boxes, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(x0, x0 + dir * 168), PITCH.y + 108, 168, PITCH.height - 216);
      ctx.strokeRect(Math.min(x0, x0 + dir * 66), PITCH.y + 188, 66, PITCH.height - 376);
      ctx.beginPath();
      ctx.arc(x0 + dir * 118, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
      ctx.fill();
      // Corner arcs.
      const cy = side === 0 ? PITCH.y : PITCH.y + PITCH.height;
      ctx.beginPath();
      ctx.arc(x0, cy, 18, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawGoals() {
    const cy = PITCH.y + PITCH.height / 2;
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x - GOAL.depth : PITCH.x + PITCH.width;
      const y0 = cy - GOAL.mouth / 2;
      // Net.
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(x0, y0, GOAL.depth, GOAL.mouth);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x0 + (i * GOAL.depth) / 4, y0);
        ctx.lineTo(x0 + (i * GOAL.depth) / 4, y0 + GOAL.mouth);
        ctx.stroke();
      }
      for (let i = 1; i < 6; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x0, y0 + (i * GOAL.mouth) / 6);
        ctx.lineTo(x0 + GOAL.depth, y0 + (i * GOAL.mouth) / 6);
        ctx.stroke();
      }
      // Posts.
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x0 - 3, y0 - 3, 6, 8);
      ctx.fillRect(x0 - 3, y0 + GOAL.mouth - 5, 6, 8);
      ctx.fillRect(side === 0 ? x0 - 3 : x0 + GOAL.depth - 3, y0 - 3, 6, 8);
      ctx.fillRect(side === 0 ? x0 - 3 : x0 + GOAL.depth - 3, y0 + GOAL.mouth - 5, 6, 8);
    }
  }

  function drawPlayer(p) {
    const team = TEAMS[p.team];
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + PLAYER.radius * 0.85, PLAYER.radius, PLAYER.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Controlled-player ring.
    if (p.controlled) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 5]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - PLAYER.radius - 22);
      ctx.lineTo(p.x - 7, p.y - PLAYER.radius - 10);
      ctx.lineTo(p.x + 7, p.y - PLAYER.radius - 10);
      ctx.closePath();
      ctx.fill();
    }
    // Body.
    const flash = p.kickFlash > 0;
    ctx.fillStyle = flash ? '#ffffff' : team.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(p.face) * (PLAYER.radius - 4), p.y + Math.sin(p.face) * (PLAYER.radius - 4));
    ctx.lineTo(p.x + Math.cos(p.face) * (PLAYER.radius + 5), p.y + Math.sin(p.face) * (PLAYER.radius + 5));
    ctx.stroke();
    // Number.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
    // Keeper gloves: a white band.
    if (p.role === 'GK') {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 9px system-ui, sans-serif';
      ctx.fillText('GK', p.x, p.y - PLAYER.radius - 12);
    }
  }

  function drawBall(ball) {
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(ball.x + 3, ball.y + 5, BALL.radius, BALL.radius * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9aa0a6';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawScoreboard(state) {
    const w = 460;
    const h = 52;
    const x = (FIELD.width - w) / 2;
    const y = 14;
    ctx.fillStyle = PALETTE.hud;
    rr(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    rr(x, y, w, h, 10);
    ctx.stroke();
    ctx.textBaseline = 'middle';
    // Ember (left, red).
    ctx.fillStyle = TEAMS.ember.color;
    rr(x + 8, y + 8, 118, h - 16, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('EMBER', x + 67, y + h / 2);
    // Azure (right, blue).
    ctx.fillStyle = TEAMS.azure.color;
    rr(x + w - 126, y + 8, 118, h - 16, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText('AZURE', x + w - 67, y + h / 2);
    // Score.
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.fillText(`${state.score.ember}  –  ${state.score.azure}`, FIELD.width / 2, y + h / 2 - 9);
    // Clock + half.
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillStyle = '#ffd166';
    const halfLabel = state.phase === 'fulltime' ? 'FULL TIME' : state.half === 1 ? '1ST HALF' : '2ND HALF';
    ctx.fillText(`${fmtClock(state)}   ${halfLabel}`, FIELD.width / 2, y + h - 13);
    // Shots, small, under the bar.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(`shots  ${state.shots.ember} – ${state.shots.azure}`, FIELD.width / 2, y + h + 16);
  }

  function overlay(title, lines, accent = '#ffffff') {
    ctx.fillStyle = 'rgba(5,15,9,0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = accent;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText(title, FIELD.width / 2, 250);
    ctx.fillStyle = '#f4fff6';
    ctx.font = '20px system-ui, sans-serif';
    lines.forEach((line, i) => {
      ctx.fillText(line, FIELD.width / 2, 330 + i * 34);
    });
  }

  function drawTitle(state) {
    drawPitch();
    drawGoals();
    // Idle players standing in formation behind the title card.
    for (const p of state.players) drawPlayer(p);
    drawBall(state.ball);
    overlay('EMBER CUP', [
      'Ember vs Azure — a tiny five-a-side match under the lanterns.',
      'Dribble, pass and shoot. Two 45-minute halves. Most goals wins the cup.',
      '',
      'WASD / arrows — move      SPACE — shoot / tackle      X — pass',
      'CLICK — pass or shoot toward the spot      TAB — switch player      P — pause      M — sound',
      '',
      'Press SPACE or click to kick off',
    ], '#ffd166');
  }

  function drawPaused() {
    overlay('PAUSED', ['Press P or SPACE to carry on.', 'M toggles the sound.'], '#ffffff');
  }

  function drawHalftime(state) {
    overlay('HALF TIME', [
      `Ember ${state.score.ember} – ${state.score.azure} Azure`,
      'Second half kicks off in a moment…',
    ], '#ffd166');
  }

  function drawFulltime(state, resultText) {
    overlay('FULL TIME', [
      `Ember ${state.score.ember}  –  ${state.score.azure} Azure`,
      resultText,
      '',
      'Press R or SPACE to play again',
    ], '#ffd166');
  }

  function draw(state, screen, resultText) {
    ctx.clearRect(0, 0, FIELD.width, FIELD.height);
    if (screen === SCREEN_TITLE) {
      drawTitle(state);
      return;
    }
    drawPitch();
    drawGoals();
    for (const p of state.players) drawPlayer(p);
    drawBall(state.ball);
    drawScoreboard(state);
    // Goal banner.
    if (state.phase === 'goal' && state.goalFlash > 0) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(5,15,9,0.55)';
      rr(FIELD.width / 2 - 260, 250, 520, 92, 14);
      ctx.fill();
      ctx.fillStyle = PALETTE.banner;
      ctx.font = 'bold 52px system-ui, sans-serif';
      ctx.fillText(state.goalMessage, FIELD.width / 2, 296);
    }
    if (screen === SCREEN_PAUSED) drawPaused();
    else if (state.phase === 'halftime') drawHalftime(state);
    else if (state.phase === 'fulltime') drawFulltime(state, resultText);
  }

  return { draw };
}
