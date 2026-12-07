import { koyaConfig as config } from "./koya-config.js";
import { cheekInPaw, cheekBlink, recliningKoya } from "./koya-poses.js";

const TAU = 2 * Math.PI;
const CELL_STEP = 1.08;
const BASELINE = 86.25;
const COMPANION_LIFT = 1.8;
const CHARACTERS = ["♥", "·", "+", "♥"];
const sleepingKoya = [
  "               @@@@",
  "              @****@",
  "             @+*****@",
  "         @@@@@@@****@",
  " @@@@@ @@++++++*@***@",
  "@****+@++++++++++@+@",
  "@****@++++++++++++@",
  "@***@+++++@@@+++++@",
  "@***@+++++@x@++@@+@",
  " @**@+++@@@xx@++++@",
  "  @@@+++@+@x@+++++@",
  "    @+@@@++@@++++@@@@@@",
  "     @+++@++++++@+++++@@",
  "     @+++@+++@@@+++++++@@",
  "      @++@@@@@++++@+++++@",
  "      @++@@@@++++@@@@@@@@",
  "       @@    @@@@",
];

export function mountKoya({ palette, font, reducedMotion }) {
  let layout;
  let image;
  let companions = [];
  const gate = document.querySelector(".intro-gate");
  let now = 0;
  let burstUntil = 0;
  let music = {};
  let playerKoya;

  if (config.playerKoya) {
    playerKoya = document.createElement("span");
    playerKoya.className = "koya-player";
    playerKoya.hidden = true;
    playerKoya.textContent = "ʕ—ᴥ—ʔ";
    playerKoya.setAttribute("aria-hidden", "true");
    const trackText = document.querySelector(".strip .track-text");
    trackText.classList.add("koya-player-enabled");
    trackText.append(playerKoya);
  }

  document.addEventListener("koya:music", ({ detail }) => {
    if (music.index !== undefined && detail.index !== music.index) {
      burstUntil = now + config.particles.songBurstMs;
    }
    music = detail;
    if (playerKoya && music.playing) playerKoya.hidden = false;
  });

  function rasterize(lines, { cw, ch, scale, dpr }) {
    const cols = Math.max(...lines.map((line) => line.length));
    const image = document.createElement("canvas");
    image.width = Math.ceil((cols * CELL_STEP + 1) * cw * dpr);
    image.height = Math.ceil((lines.length * CELL_STEP + 1) * ch * dpr);
    const pen = image.getContext("2d");
    pen.setTransform(dpr, 0, 0, dpr, 0, 0);
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.font = "bold " + 13 * scale * 1.05 + "px " + font;
    lines.forEach((line, row) => {
      for (let col = 0; col < line.length; col++) {
        const char = line[col];
        if (char === " ") continue;
        pen.fillStyle = palette[char];
        pen.fillText(char, (col * CELL_STEP + 1) * cw, (row * CELL_STEP + 1) * ch);
      }
    });
    return image;
  }

  function placeCompanion(lines, blink, settings, { col, topRow, bottomRow, right, size }) {
    const { left, top, cw, ch, scale, dpr, art } = layout;
    const x = Math.max(left + col * cw, art.left + 8);
    const bottom = Math.min(top + bottomRow * ch, art.bottom - 8);
    const minTop = Math.max(top + topRow * ch, art.top + 8);
    const availableRight = Math.min(right, art.right - 8);
    const width = (Math.max(...lines.map((line) => line.length)) * CELL_STEP + 1) * cw;
    const height = (lines.length * CELL_STEP + 1) * ch;
    const factor = Math.min(size, (availableRight - x - 1 / dpr) / width,
                            (bottom - minTop - 1 / dpr) / (height + COMPANION_LIFT * ch));
    if (width * factor < config.companions.minWidth) return null;

    const metrics = { cw: cw * factor, ch: ch * factor, scale: scale * factor, dpr };
    const frames = [rasterize(lines, metrics)];
    if (blink) frames.push(rasterize(blink, metrics));
    const [frame] = frames;
    return { frames, settings, x, y: bottom - frame.height / dpr, w: frame.width / dpr,
             h: frame.height / dpr, step: metrics.ch, scale: metrics.scale };
  }

  function fit(value) {
    layout = value;
    image = rasterize(sleepingKoya, layout);
    const { left, cw, width, height } = layout;
    const portrait = height > width;
    const phone = width <= 480;
    const gap = Math.max(8, cw * 1.25);

    // These pockets sit outside the bouquet's projected envelope through a full turn.
    // In portrait the third figure can sit below the stem, with more room to breathe.
    const cheek = {
      col: portrait ? (phone ? 10 : 11) : 8, topRow: 61.8, bottomRow: phone ? 92 : 89,
      right: left + 39 * cw, size: phone ? .93 : .90,
    };
    const recliningBesideStem = {
      col: 70, topRow: 74.5, bottomRow: 89, right: left + 93 * cw - gap, size: .60,
    };
    const recliningBelowStem = {
      col: phone ? 60 : 63, topRow: 85.6, bottomRow: phone ? 111 : 106,
      right: recliningBesideStem.right, size: phone ? .88 : .83,
    };
    const reclining = config.companions.reclining;
    const below = portrait ? placeCompanion(recliningKoya, null, reclining, recliningBelowStem) : null;
    companions = [
      placeCompanion(cheekInPaw, cheekBlink, config.companions.cheek, cheek),
      below ?? placeCompanion(recliningKoya, null, reclining, recliningBesideStem),
    ].filter(Boolean);
  }

  function burstStrength() {
    return Math.max(0, (burstUntil - now) / config.particles.songBurstMs);
  }

  function drawCompanion(pen, figure, mood, simple, beatCycle) {
    const { frames, settings, x, y, w, h, step, scale } = figure;
    const { phase, breathRate, blinkMs, blinkHoldMs } = settings;
    const awake = frames.length === 2;
    const blink = awake && !simple && (now + blinkMs * phase) % blinkMs < blinkHoldMs;
    // The cached sleeping pose breathes through three eased positions: rest, lift, rest.
    const breath = .5 - .5 * Math.cos((now / (mood.breathMs * breathRate) + phase) * TAU);
    const beat = beatCycle === null ? 0 : .5 - .5 * Math.cos((beatCycle + phase) * TAU);
    const lift = (breath * mood.depth + beat * mood.beatDepth) * (simple ? .35 : 1);
    const top = y - lift * step;
    pen.drawImage(frames[Number(blink)], x, top, w, h);

    const burst = burstStrength();
    const hearts = burst > 0 || music.playing && mood.hearts > 0;
    const drift = (now / config.particles.zDriftMs + phase) % 1;
    const px = x + w * (.83 + drift * .09);
    const py = top + h * (.135 - drift * .075);
    pen.globalAlpha = Math.sin(drift * Math.PI) * (.55 + burst * .23);
    if (!awake) {
      pen.fillStyle = palette.z;
      pen.font = "bold " + 13 * scale * mood.zSize + "px " + font;
      pen.fillText("z", px, py);
    }
    if (hearts) {
      pen.fillStyle = palette["*"];
      pen.font = "bold " + 13 * scale + "px " + font;
      pen.fillText("♥", awake ? px : x + w * .95, awake ? py : top + h * .19);
    }
    pen.globalAlpha = 1;
  }

  function drawParticles(pen, mood, simple) {
    const { left, top, cw, ch, scale } = layout;
    pen.font = "bold " + 13 * scale * mood.zSize + "px " + font;
    pen.fillStyle = palette.z;
    const cycle = now / config.particles.zDriftMs;
    for (let i = 0; i < (simple ? 1 : 2); i++) {
      const phase = (cycle + i * .46 + .22) % 1;
      pen.globalAlpha = Math.sin(phase * Math.PI) * .85;
      pen.fillText("z", left + (110 + phase * 4) * cw, top + (72 - phase * (simple ? 2 : 7)) * ch);
    }
    const burst = burstStrength();
    const hearts = Math.max(music.playing ? mood.hearts : 0, burst ? 4 : 0);
    pen.font = "bold " + 13 * scale + "px " + font;
    pen.fillStyle = palette["*"];
    for (let i = 0; i < (simple ? Math.min(1, hearts) : hearts); i++) {
      const phase = (now / config.particles.driftMs + i * .27) % 1;
      pen.globalAlpha = Math.sin(phase * Math.PI) * (.52 + .35 * burst);
      pen.fillText(CHARACTERS[i], left + (119 + i * .95 + phase) * cw,
                   top + (82 - phase * (simple ? 2 : 10) - i * .7) * ch);
    }
    pen.globalAlpha = 1;
  }

  function draw(pen, seconds) {
    now = seconds * 1000;
    const mood = config.moods[music.mood] || config.moods.slow;
    const time = music.position?.() ?? 0;
    const simple = reducedMotion.matches;
    const beatCycle = music.playing && mood.beatDepth ? time * (music.bpm || mood.bpm) / 60 : null;
    const beat = beatCycle === null ? 0 : .5 - .5 * Math.cos(beatCycle * TAU);
    const breath = .5 - .5 * Math.cos(now * TAU / mood.breathMs);
    const lift = (breath * mood.depth + beat * mood.beatDepth) * (simple ? .35 : 1);
    const { left, top, cw, ch, dpr } = layout;
    if (gate.hidden) {
      pen.drawImage(image, left + 93 * cw, top + (BASELINE - (sleepingKoya.length - 1) * CELL_STEP - lift - 1) * ch,
                    image.width / dpr, image.height / dpr);
      drawParticles(pen, mood, simple);
      for (const figure of companions) drawCompanion(pen, figure, mood, simple, beatCycle);
    }
    if (playerKoya) {
      const nod = mood.beatDepth ? beat : breath;
      playerKoya.style.transform = "translateY(" + (music.playing ? -(simple ? .5 : 2) * nod : 0) + "px)";
    }
  }

  return { fit, draw };
}
