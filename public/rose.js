(() => {
  const PALETTE_NAME = "blue";
  const palettes = {
    blue: {
      background: "#050b16", glow: "#112341", text: "#d6ecff",
      stars: ["#3b5474", "#6b8eaf", "#bacfe4", "#f2f8ff"],
      sunflower: ["#223f78", "#345eb0", "#507bcd", "#76a4eb", "#acd7ff", "#e1f4ff"],
      seeds: ["#112344", "#1c355d", "#294b7e", "#3b65a1", "#729cd8", "#9fc8f6"],
      rose: ["#172755", "#273c7a", "#3c56a4", "#5c7ccd", "#8ba5f1", "#c0d4ff"],
      red: ["#102654", "#1d417e", "#285ca8", "#3d79c5", "#6ba8ea", "#a5d4ff"],
      round: ["#1f385c", "#315381", "#4b73a5", "#779ad1", "#a3c7f0", "#dcf2ff"],
      pale: ["#354968", "#617d9d", "#8da9c5", "#b0ceed", "#d0e7fe", "#f1f9ff"],
      foliage: ["#0d2430", "#153544", "#215065", "#356b83", "#5393ad", "#79b8d0"],
      paper: ["#14233d", "#263a59", "#3b567d", "#587aa8", "#83aed9", "#c3dffc"],
      koya: { "@": "#365780", "+": "#95c6f6", "*": "#d5edff", "x": "#6389c7", z: "#abc9f5" },
    },
    multicolor: {
      background: "#080b16", glow: "#231f37", text: "#d6ecff",
      stars: ["#534963", "#896d8c", "#c9c0d8", "#fffaff"],
      sunflower: ["#713511", "#994608", "#c77810", "#eda529", "#ffc749", "#ffe997"],
      seeds: ["#4c240f", "#6b3b17", "#8b5520", "#ad752e", "#d4a350", "#f0c977"],
      rose: ["#631631", "#8b1d40", "#b42958", "#d85378", "#f385a5", "#ffc5d9"],
      red: ["#501425", "#7a1b2b", "#a52430", "#d24147", "#ef6767", "#ffa697"],
      round: ["#402a68", "#603f92", "#825ab9", "#a781d6", "#c6a8e8", "#f0ddff"],
      pale: ["#554460", "#8a7494", "#ad9bb7", "#d5c7dc", "#f2e8f5", "#fffaff"],
      foliage: ["#132b1e", "#25452e", "#375f40", "#508052", "#77a768", "#9dd08a"],
      paper: ["#4b2339", "#68334c", "#904965", "#b96886", "#e592aa", "#ffc9d5"],
      koya: { "@": "#365780", "+": "#95c6f6", "*": "#d5edff", "x": "#6389c7", z: "#abc9f5" },
    },
  };
  const palette = palettes[PALETTE_NAME];
  const root = document.documentElement;
  for (const key of ["background", "glow", "text"]) root.style.setProperty("--" + key, palette[key]);
  document.querySelector('meta[name="theme-color"]').content = palette.background;
  const stage = document.querySelector(".rose");
  const canvas = stage.querySelector("canvas");
  const context = canvas.getContext("2d");
  const area = document.querySelector(".art-space");
  const message = document.querySelector(".message");
  if (!context) return;

  const columns = 126;
  const rows = 90;
  const depths = new Float32Array(columns * rows);
  const cells = new Uint32Array(depths.length);
  const ink = ".,:;-=+*ox%#@";
  const font = 'Consolas, Monaco, Menlo, "Courier New", monospace';
  const tau = 2 * Math.PI;
  const points = [];
  const materials = Object.keys(palette).filter((key) => Array.isArray(palette[key]) && key !== "stars");
  const shades = materials.flatMap((key) => palette[key]);
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let seed = 4627;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  }

  const stars = Array.from({ length: 155 }, () => ({
    x: random(), y: random(), light: Math.floor(random() ** 1.7 * 4),
  }));

  function add(x, y, z, material, brightness, density) {
    points.push({ x, y, z, material, brightness, density });
  }

  // Each filled bloom is a radial surface facing outward and slightly upward.
  function flower(kind, x, y, z, size, turn = 0) {
    const face = Math.atan2(x, z) + turn;
    const sx = Math.sin(face);
    const cz = Math.cos(face);
    const tilt = kind === "sunflower" ? .20 : .38;
    const radials = Math.round(24 + 13 * size);
    const segments = Math.round(65 + 45 * size);
    for (let ri = 0; ri <= radials; ri++) {
      const r = ri / radials;
      const ringSegments = Math.max(8, Math.round(segments * (.19 + .81 * r)));
      for (let ai = 0; ai < ringSegments; ai++) {
        const around = ai * tau / ringSegments + (ri % 2) * .025;
        let material = kind;
        let edge, depth, brightness, density;
        if (kind === "sunflower") {
          const ray = .5 + .5 * Math.cos(around * 15 + r * 1.6);
          edge = r < .45 ? 1 : .80 + ray * .20;
          if (r < .43) {
            material = "seeds";
            depth = .20 + .12 * (1 - r * 2.1);
            brightness = 2.5 + 1.15 * Math.sin(around * 12 + r * 75) ** 2;
            density = 9 + Math.floor(random() * 4);
          } else {
            depth = .05 + .21 * ray - .11 * r * r;
            brightness = 1.6 + 2.65 * ray + .85 * r + (r < .54 ? .65 : 0);
            density = 7 + Math.floor(random() * 5);
          }
        } else if (kind === "pale") {
          const ray = .5 + .5 * Math.cos(around * 7 - r);
          edge = r < .28 ? 1 : .67 + .33 * ray ** .55;
          depth = r < .25 ? .19 : .03 + .13 * ray * r;
          brightness = r < .25 ? 1.7 : 2.25 + ray * 1.8 + r * .7;
          density = r < .25 ? 9 : 7 + Math.floor(random() * 5);
        } else {
          const round = kind === "round";
          const swirl = .5 + .5 * Math.cos(around * (round ? 8 : 5) + r * (round ? 38 : 27));
          const rim = .5 + .5 * Math.sin(around * 8 + r * 15);
          edge = .91 + .09 * rim;
          depth = .37 * (1 - r ** 1.65) + .24 * swirl - .06 * r;
          brightness = .95 + 2.5 * swirl + 1.4 * r;
          density = 6 + Math.floor(swirl * 3 + random() * 3);
        }
        const u = Math.cos(around) * r * edge * size;
        const v = Math.sin(around) * r * edge * size;
        const bulge = (depth - v * tilt) * size;
        add(x + cz * u + sx * bulge, y + v + depth * tilt * size,
            z - sx * u + cz * bulge, material, brightness + random() * .62, density);
      }
    }
  }

  const heads = [
    ["sunflower", 0, 2.60, 1.34, .74, 0],
    ["rose", -.94, 3.00, .79, .63, -.06], ["rose", .98, 3.13, .75, .63, .10],
    ["round", .10, 3.43, .38, .59, .12], ["round", -1.25, 2.61, -.55, .61, -.28],
    ["red", -.64, 3.12, -.94, .64, -.02], ["rose", .54, 3.13, -1.01, .66, .10],
    ["round", 1.28, 2.59, -.57, .62, -.10], ["sunflower", .04, 2.46, -1.25, .65, .12],
    ["pale", -1.49, 2.61, .31, .39, .25], ["pale", 1.48, 2.72, .32, .39, -.25],
    ["pale", -.87, 2.35, 1.02, .37, -.26], ["pale", .86, 2.32, 1.02, .34, .21],
    ["pale", -.98, 2.42, -.96, .37, -.22], ["pale", 1.02, 2.44, -.94, .36, .21],
  ];
  for (const head of heads) flower(...head);

  // Flat tapered leaves give the dome dark seams between the flower heads.
  for (let n = 0; n < 24; n++) {
    const direction = n * 2.39996;
    const tier = n % 4;
    const cos = Math.cos(direction);
    const sin = Math.sin(direction);
    const y0 = 2.07 + tier * .31;
    const width = .14 + (n % 3) * .026;
    for (let j = 0; j <= 18; j++) {
      const t = j / 18;
      const radius = (.48 + (n % 4) * .091) + t * (.73 + (tier === 0 ? .19 : 0));
      for (let k = -4; k <= 4; k++) {
        const lateral = Math.sin(Math.PI * t) ** .82 * (k / 4) * width;
        const crease = Math.abs(k / 4);
        add(cos * radius - sin * lateral,
            y0 + t * (.29 + .12 * (n % 3)) - crease * .065,
            sin * radius + cos * lateral,
            "foliage", k === 0 ? 4 : 2.5 + crease, k === 0 ? 5 : 7 + (j + k + 5) % 4);
      }
    }
  }

  // The tapered wrap has irregular paper folds and a short, bound stem underneath.
  for (let i = 0; i <= 54; i++) {
    const t = i / 54;
    const segments = Math.round(25 + 122 * t);
    for (let j = 0; j < segments; j++) {
      const a = j * tau / segments + (i % 2) * .02;
      const fold = Math.sin(a * 7 + t * 1.5);
      const r = .11 + .99 * t ** .91 + fold * t * .077;
      const y = .62 + t * (1.51 + .20 * Math.sin(2 * a + .9));
      const glint = .5 + .5 * Math.sin(25 * t - 3 * a + .75 * fold);
      add(Math.cos(a) * r, y, Math.sin(a) * r, "paper",
          1.1 + 1.48 * (fold + 1) / 2 + 1.4 * glint ** 4 + (t > .985 ? 1.15 : 0),
          6 + Math.floor(random() * 6));
    }
  }
  for (let i = 0; i < 40; i++) {
    const t = i / 39;
    for (let j = 0; j < 32; j++) {
      const a = j * tau / 32;
      const material = t > .73 && t < .90 ? "paper" : "foliage";
      add(Math.cos(a) * .12, .12 + t * .53, Math.sin(a) * .12, material, 3.5 + random(), 7 + j % 5);
    }
  }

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

  const pointCount = points.length;
  const coordinates = new Float64Array(pointCount * 3);
  const brightness = new Float32Array(pointCount);
  const materialOffsets = new Uint8Array(pointCount);
  const glyphs = new Uint8Array(pointCount);
  for (let i = 0; i < pointCount; i++) {
    const p = points[i];
    coordinates[i * 3] = p.x;
    coordinates[i * 3 + 1] = p.y;
    coordinates[i * 3 + 2] = p.z;
    brightness[i] = p.brightness;
    materialOffsets[i] = materials.indexOf(p.material) * 6;
    glyphs[i] = p.density;
  }
  points.length = 0;

  let layout;
  let seconds = 0;
  let angle = 0;
  let pendingFrame = 0;
  let lastDraw;
  let nextDraw;
  let resizeTimer;

  function fit() {
    const v = stage.getBoundingClientRect();
    const a = area.getBoundingClientRect();
    if (!a.width || !a.height) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(v.width * dpr);
    canvas.height = Math.round(v.height * dpr);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.font = "bold 13px " + font;
    const unitW = Math.max(8.5, context.measureText("@").width * 1.06);
    const unitH = 9.15;
    const scale = Math.min(a.width / (columns * unitW), a.height / (rows * unitH));
    const cw = unitW * scale;
    const ch = unitH * scale;
    const left = a.left - v.left + (a.width - columns * cw) / 2;
    const top = a.top - v.top + (a.height - rows * ch) / 2;
    layout = { width: v.width, height: v.height, cw, ch, left, top, scale };
    if (message.scrollHeight > message.clientHeight) message.tabIndex = 0;
    else message.removeAttribute("tabindex");
    draw();
  }

  function draw() {
    if (!layout) return;
    const { width, height, cw, ch, left, top, scale } = layout;
    context.clearRect(0, 0, width, height);
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = "bold " + 13 * scale + "px " + font;
    for (const star of stars) {
      const pulse = Math.sin(seconds * (.65 + star.y * .7) + star.x * tau);
      const light = Math.min(3, star.light + Number(pulse > .91));
      context.fillStyle = palette.stars[light];
      context.fillText(light === 3 ? "+" : light === 2 ? ":" : ".",
                       star.x * width + pulse * cw * .45, star.y * height);
    }
    depths.fill(-Infinity);
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    for (let i = 0, offset = 0; i < pointCount; i++, offset += 3) {
      const px = coordinates[offset];
      const py = coordinates[offset + 1];
      const pz = coordinates[offset + 2];
      const x = px * cos - pz * sin;
      const z = px * sin + pz * cos;
      const perspective = 1 + z * .035;
      const col = Math.round(62 + x * 25.5 * perspective);
      const row = Math.round(85 - (py + z * .23) * 16.2 * perspective);
      if (col < 0 || col >= columns || row < 0 || row >= rows) continue;
      const cell = row * columns + col;
      if (depths[cell] > z) continue;
      depths[cell] = z;
      cells[cell] = i;
    }

    for (let i = 0; i < depths.length; i++) {
      if (depths[i] === -Infinity) continue;
      const index = cells[i];
      const shade = Math.max(0, Math.min(5, Math.round(brightness[index] + depths[i] * .53)));
      context.fillStyle = shades[materialOffsets[index] + shade];
      context.fillText(ink[glyphs[index]], left + (i % columns + .5) * cw,
                       top + (Math.floor(i / columns) + .5) * ch);
    }
    context.font = "bold " + 13 * scale * 1.05 + "px " + font;
    const breath = .5 - .5 * Math.cos(seconds * tau / 5.2);
    sleepingKoya.forEach((line, row) => {
      for (let col = 0; col < line.length; col++) {
        const char = line[col];
        if (char === " ") continue;
        context.fillStyle = palette.koya[char];
        context.fillText(char, left + (86 + col * 1.08) * cw, top + (62.5 + row * 1.08 - breath) * ch);
      }
    });
    context.fillStyle = palette.koya.z;
    const zCycle = seconds / 4.4;
    for (let i = 0; i < 2; i++) {
      const phase = (zCycle + i * .46 + .22) % 1;
      context.globalAlpha = Math.sin(phase * Math.PI) * .85;
      context.fillText("z", left + (106 + phase * 4) * cw, top + (66.5 - phase * 7) * ch);
    }
    context.globalAlpha = 1;
  }

  function scheduleFit() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(fit, 100);
  }

  function frame(now) {
    const interval = 1000 / 30;
    if (nextDraw === undefined || now >= nextDraw - .6) {
      const delta = lastDraw === undefined ? 0 : (now - lastDraw) / 1000;
      seconds += delta;
      angle = (angle + delta * (reducedMotion.matches ? .096 : .40)) % tau;
      lastDraw = now;
      nextDraw = nextDraw === undefined ? now + interval
        : Math.max(nextDraw + interval, now + interval * .6);
      draw();
    }
    pendingFrame = requestAnimationFrame(frame);
  }

  function syncVisibility() {
    cancelAnimationFrame(pendingFrame);
    lastDraw = undefined;
    nextDraw = undefined;
    pendingFrame = document.hidden ? 0 : requestAnimationFrame(frame);
  }

  stage.hidden = false;
  const resize = new ResizeObserver(scheduleFit);
  resize.observe(area);
  resize.observe(stage);
  resize.observe(message.querySelector("p"));
  window.addEventListener("orientationchange", scheduleFit);
  document.addEventListener("visibilitychange", syncVisibility);
  fit();
  syncVisibility();
})();
