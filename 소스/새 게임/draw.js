/* ═══ 8. 종이 인형극 무대 그리기 ═══ */
const canvas = $("stage"), main = canvas.getContext("2d");
let g = main;                                   // 지금 그리는 도화지
let W = 1600; const H = 900, ROCKET_Y = 535;
let landed = false, smoke = [];
let clock = 0, shake = 0, shownKm = 0, power = 0, tilt = 0;
const WORLD = () => 14000 * goalKm / GOAL_KM;   // 전체 여행의 그림 길이
const INK = "#3a1d3d";
let plain = false;

function resize() {
  const ratio = Math.min(devicePixelRatio || 1, 1.5);
  canvas.width = innerWidth * ratio;
  canvas.height = innerHeight * ratio;
  W = H * innerWidth / Math.max(1, innerHeight);
}
addEventListener("resize", resize);
resize();

// 종이 한 장: 색을 칠하고 아래로 그림자를 떨어뜨린다
function paper(shape, color, lift = 5) {
  const path = typeof shape === "string" ? new Path2D(shape) : shape;
  if (plain) { flat(path, color); return; }
  g.save();
  g.shadowColor = "rgba(35,10,45,.38)";
  g.shadowBlur = lift * 1.6;
  g.shadowOffsetY = lift * g.getTransform().d;
  g.fillStyle = color;
  g.fill(path);
  g.restore();
}
function flat(shape, color) { g.fillStyle = color; g.fill(typeof shape === "string" ? new Path2D(shape) : shape); }
function line(shape, color, width) { g.strokeStyle = color; g.lineWidth = width; g.lineCap = g.lineJoin = "round"; g.stroke(new Path2D(shape)); }
function disc(x, y, r) { const p = new Path2D(); p.arc(x, y, r, 0, 7); return p; }
function at(x, y, scale, angle, fn) { g.save(); g.translate(x, y); g.rotate(angle); g.scale(scale, scale); fn(); g.restore(); }
function words(text, x, y, size, color) { g.font = `${size}px Jua, "Malgun Gothic", sans-serif`; g.textAlign = "center"; g.fillStyle = color; g.fillText(text, x, y); }

// 자주 쓰는 그림은 한 번만 그려 두고 도장처럼 찍는다
const stamps = {};
function stamp(name, w, h, fn) {
  if (!stamps[name]) {
    const c = document.createElement("canvas"), old = g;
    c.width = w * 1.5; c.height = h * 1.5;
    g = c.getContext("2d");
    g.scale(1.5, 1.5);
    g.translate(w / 2, h / 2);
    fn();
    g = old;
    stamps[name] = c;
  }
  g.drawImage(stamps[name], -w / 2, -h / 2, w, h);
}
function starShape(points, r, inner, soft = 0) {
  const p = new Path2D(), list = [];
  for (let i = 0; i < points * 2; i++) {
    const a = Math.PI * i / points - Math.PI / 2, d = i % 2 ? r * inner : r;
    list.push([Math.cos(a) * d, Math.sin(a) * d]);
  }
  list.forEach(([x, y], i) => {
    const [nx, ny] = list[(i + 1) % list.length], [px, py] = list[(i || list.length) - 1];
    if (!i) p.moveTo(x + (px - x) * soft, y + (py - y) * soft); else p.lineTo(x + (px - x) * soft, y + (py - y) * soft);
    p.quadraticCurveTo(x, y, x + (nx - x) * soft, y + (ny - y) * soft);
  });
  p.closePath();
  return p;
}
const STAR = starShape(5, 50, 0.62, 0.42), CANDY = starShape(8, 15, 0.72, 0.4), POINT = starShape(5, 10, 0.45, 0.1);

/* 등장인물 */
function drawStar(x, y, r, color = "#ffd34d", talk = false, look = 0) {
  at(x, y, r / 50, Math.sin(clock * 2 + x) * 0.07, () => {
    paper(STAR, color);
    const blink = clock * 0.7 % 3 < 0.12;
    if (blink) line("M-20-4h12M8-4h12", INK, 4);
    else { flat(disc(-14 + look, -4, 5.5), INK); flat(disc(14 + look, -4, 5.5), INK); flat(disc(-12 + look, -6, 2), "#fff"); flat(disc(16 + look, -6, 2), "#fff"); }
    flat(disc(-24, 7, 5), "#ff9a7a"); flat(disc(24, 7, 5), "#ff9a7a");
    if (talk) { g.fillStyle = "#b3264c"; g.beginPath(); g.ellipse(0, 10, 7, 3 + 5 * Math.abs(Math.sin(clock * 13)), 0, 0, 7); g.fill(); }
    else line("M-7 8q7 7 14 0", INK, 3.5);
  });
}
function drawOwl(talk) {
  paper("M-44 48V-14Q-46-42-34-50L-18-40Q0-46 18-40L34-50Q46-42 44-14V48z", "#8d5a3b");
  flat("M-26 48V16Q0 0 26 16V48z", "#f1d3a2");
  for (const s of [-1, 1]) { paper(disc(s * 17, -14, 17), "#fff6e2", 2); flat(disc(s * 15, -13, clock * 0.6 % 4 < 0.12 ? 1 : 7), INK); }
  const open = talk ? 4 + 7 * Math.abs(Math.sin(clock * 13)) : 3;
  flat(`M-8 0H8L0 ${9 + open}z`, "#f2a12e");
  line("M-42-18Q-40-64 0-62T42-18", INK, 5);
  paper("M-51-26h13v24h-13zM38-26h13v24h-13z", "#e8446d", 2);
  line("M-44-2Q-40 20-14 20", INK, 4);
}
function drawFace() {
  const old = g, box = $("face");
  g = box.getContext("2d");
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, 152, 152);
  flat(disc(76, 76, 74), talking?.who === "T" ? "#bfe3da" : "#5c3b86");
  g.translate(76, 80);
  if (talking?.who === "T") at(0, 0, 1.12, 0, () => drawOwl(true)); else drawStar(0, -2, 58, "#ffd34d", !!talking);
  g = old;
}

/* 우유갑 로켓 */
const milkDrops = [];
function drawRocket(x, y) {
  const flying = state === "running" || state === "ending";
  if (attention >= 75 && state === "running") {               // 집중이 아주 높으면 무지개가 나온다
    ["#e8446d", "#f58a3c", "#ffd34d", "#3fb58f", "#4a8fd6", "#8a62c4"].forEach((c, i) => {
      g.strokeStyle = c; g.lineWidth = 15; g.lineCap = "butt"; g.beginPath();
      for (let d = 0; d <= 420; d += 20) g.lineTo(x - 37 + i * 15 + Math.sin(clock * 6 - d / 60) * d / 18, y + 120 + d);
      g.stroke();
    });
  }
  at(x, y, 1, tilt, () => {
    if (power > 0.03) for (const s of [-34, 34]) {             // 빨대 분사구에서 나오는 종이 불꽃
      const f = power * (calm ? 1 : 1 + 0.13 * Math.sin(clock * 41 + s));
      at(s, 146, 1, 0, () => {
        g.scale(0.7 + f * 0.35, f);
        paper("M-22 0Q-36 60 0 130Q36 60 22 0z", "#ef5a3c", 3); flat("M-14 0Q-22 40 0 88Q22 40 14 0z", "#ffb03b"); flat("M-7 0Q-10 24 0 50Q10 24 7 0z", "#fff3c2");
      });
    }
    stamp("rocket", 300, 420, () => {
      for (const s of [-34, 34]) { paper(`M${s - 11} 95h22v50h-22z`, "#fff"); for (let i = 0; i < 3; i++) flat(`M${s - 11} ${104 + i * 15}l22-7v7l-22 7z`, "#e8446d"); }
      paper("M-62 40L-122 118L-112 136L-62 112zM80 40L132 118L122 136L80 112z", "#1f9c86");
      line("M22-150V-186L50-204", "#fff", 11); line("M22-150V-186L50-204", "#3fb58f", 4);        // 꽂아 둔 빨대
      paper("M66-70L88-88V90L66 108z", "#d9c3b0");
      paper("M66-70L56-122L76-132L88-88z", "#b9304f");
      paper("M-66-70H66V108H-66z", "#fffaf0");
      paper("M-66-70L-54-122H56L66-70z", "#e8446d");
      paper("M-56-148H58V-120H-56z", "#c72f56", 3);
      line("M-48-134H50", "#f2809c", 3);
      flat("M-66 52Q-44 36-22 52T22 52T66 50V108H-66z", "#ff8fab");
      words("뇌파우유", 0, 92, 31, "#fff");
      paper(disc(0, -10, 47), "#f4b63a", 3); flat(disc(0, -10, 38), "#3b2a6b");
    });
    drawStar(0, -8, 33, "#ffd34d", talking?.who === "S" || falling, Math.sin(clock * 0.8) * 2);
    line("M-24-28Q-14-40 0-41", "rgba(255,255,255,.65)", 4);
  });
  if (flying && power > 0.2 && Math.random() < 0.5) milkDrops.push({ x: x + pick([-34, 34]) + (Math.random() - 0.5) * 20, y: y + 200, vx: (Math.random() - 0.5) * 90, r: 5 + Math.random() * 9, life: 1 });
}

/* 하늘 색: [위치, 위, 가운데, 아래] */
const SKY = [[0, "#4b3277", "#d65f7e", "#ffb871"], [0.12, "#5f93cf", "#f0b2c6", "#ffe2c2"], [0.27, "#0e2c49", "#16676c", "#79c99c"],
  [0.48, "#291848", "#573180", "#b0689c"], [0.71, "#3a1130", "#8a2745", "#dd9040"], [1, "#121648", "#2c3b98", "#7a76d8"]];
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
function mix(a, b, t) { const x = rgb(a), y = rgb(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t))})`; }
const backStars = Array.from({ length: 70 }, () => [Math.random(), Math.random() * H, 0.3 + Math.random() * 0.8, Math.random() * 6]);
function drawSky(p) {
  let i = 0;
  while (i < SKY.length - 2 && p > SKY[i + 1][0]) i++;
  const t = clamp((p - SKY[i][0]) / (SKY[i + 1][0] - SKY[i][0]), 0, 1), fill = g.createLinearGradient(0, 0, 0, H);
  [0, 0.55, 1].forEach((s, n) => fill.addColorStop(s, mix(SKY[i][n + 1], SKY[i + 1][n + 1], t)));
  g.fillStyle = fill;
  g.fillRect(-60, -60, W + 120, H + 120);
  const show = p < 0.06 ? 0.5 : clamp((p - 0.18) * 6, 0, 1);
  if (show > 0) for (const [x, y, s, turn] of backStars) {
    g.globalAlpha = show * (0.65 + 0.35 * Math.sin(clock * 1.5 + turn));
    at(x * W, (y + p * WORLD() * 0.12) % H, s, turn, () => flat(POINT, "#fff0b8"));
  }
  g.globalAlpha = 1;
}

/* 장소마다 놓인 것들. w는 출발점에서의 높이(그림 칸) */
const CLOUD = "M-150 45Q-190 40-180 5T-120-22Q-110-75-50-68T25-62Q80-85 105-35T160-10Q195 15 165 45z";
const clouds = Array.from({ length: 26 }, (_, i) => ({ x: (i * 0.37 + 0.08) % 1, p: 0.055 + i * 0.0068, s: 0.7 + (i * 7 % 5) * 0.22, far: i % 3 }));
function cloud(tint) { stamp("cloud" + tint, 420, 220, () => { paper(CLOUD, ["#fffaf2", "#ffe0e0", "#e4e2f7"][tint]); line("M-90 5Q-70-20-45-5M20-10Q45-35 70-8", ["#f0dccb", "#f6bfc4", "#c4c1e6"][tint], 6); }); }

function whale(color, belly, sleep) {
  paper("M200 10Q250-10 262-62Q290-40 312-66Q318 5 226 44z", color);
  paper("M-230 20Q-225-105-60-105Q110-105 215 5Q230 40 190 55Q60 125-90 110Q-225 95-230 20z", color);
  flat("M-226 38Q-120 70 40 45Q-20 112-90 110Q-205 98-226 38z", belly);
  line("M-190 62Q-130 82-60 78M-160 84Q-110 98-60 96", color, 4);
  paper("M-30 60Q10 130 62 132Q58 80 24 44z", color, 3);
  if (sleep) line("M-160-2q14 13 28 0", INK, 6); else { flat(disc(-146, -4, 11), INK); flat(disc(-142, -8, 4), "#fff"); }
  flat(disc(-176, 24, 13), "#ff9fb2");
}
function city() {
  const base = ROCKET_Y + 158;
  [["#7d3f75", 330, 71, 0.6], ["#57305f", 235, 47, 0.8]].forEach(([c, tall, n, f], k) => {
    let d = "M-1500 900";
    for (let x = -1500, i = 0; x < 1500; x += 120, i++) { const top = 760 - tall * (0.45 + ((i * n) % 11) / 20); d += `V${top}H${x + 74}V${top + 34}H${x + 120}`; }
    paper(d + "V1300H-1500z", c);
    g.globalAlpha = 0.9;
    for (let x = -1480, i = 0; x < 1500; x += 60, i++) if ((i * 7 + k) % 3) flat(`M${x + 14} ${640 + (i * 53) % 90}h13v17h-13z`, "#ffc861");
    g.globalAlpha = 1;
  });
  paper(`M-760 ${base}H760V1400H-760z`, "#c2543f"); paper(`M-790 ${base - 14}H790V${base + 16}H-790z`, "#e8785a");
  for (let x = -720; x < 740; x += 90) line(`M${x} ${base + 50}h44M${x + 45} ${base + 84}h44`, "#a53f33", 6);
  // 빨랫줄, 물탱크, 평상 발사대
  line(`M250 ${base - 12}V${base - 190}M640 ${base - 12}V${base - 190}`, "#4a2a45", 9);
  line(`M250 ${base - 182}Q445 ${base - 140} 640 ${base - 182}`, "#fff3dc", 4);
  const wind = Math.sin(clock * 2) * 0.06;
  [[320, "#fff3dc", "M-26 0H26L34 14V34H22V70H-22V34H-34V14z"], [420, "#f4b63a", "M-24 0H24L28 74H6L0 30L-6 74H-28z"], [530, "#3fb58f", "M-30 0H30V62H-30z"]].forEach(([x, c, d], i) => at(x, base - 166, 1, wind * (i + 1) * 0.7, () => paper(d, c, 4)));
  paper(`M-640 ${base - 12}V${base - 150}Q-560 ${base - 176}-480 ${base - 150}V${base - 12}z`, "#2f8fa0"); line(`M-636 ${base - 100}H-484M-636 ${base - 56}H-484`, "#1f6d80", 6);
  paper(`M-150 ${base - 30}H150V${base - 12}H-150z`, "#f4b63a"); line(`M-120 ${base - 10}V${base + 6}M120 ${base - 10}V${base + 6}`, "#8a5a1e", 10);
  // 박수 치는 옥상 고양이
  const clap = Math.abs(Math.sin(clock * (state === "running" ? 9 : 2))) * 13;
  at(-300, base - 62, 1, 0, () => {
    paper("M-38 50Q-52-4-34-32L-32-66L-10-48H12L34-66L36-32Q54-4 40 50z", "#4a3a56");
    flat(disc(-14, -24, 5), "#ffe27a"); flat(disc(16, -24, 5), "#ffe27a"); line("M-6-12l7 5 7-5", "#ffb3c4", 3);
    paper(disc(-6 - clap, 14, 12), "#fff3dc", 2); paper(disc(8 + clap, 14, 12), "#fff3dc", 2);
    line("M40 46Q86 40 74 4", "#4a3a56", 12);
  });
}
function aurora(near) {
  if (near <= 0) return;
  ["#37c98f", "#8fe3a8", "#2aa7a5", "#c58be0", "#f29ac0"].forEach((c, i) => {
    g.globalAlpha = near * (0.42 - i * 0.04);
    const x0 = W * (0.04 + i * 0.2), p = new Path2D();
    for (let y = -20; y <= 720; y += 30) p.lineTo(x0 + Math.sin(y / 130 + clock * 0.7 + i) * 60, y - 40);
    for (let y = 720; y >= -20; y -= 30) p.lineTo(x0 + 190 + Math.sin(y / 130 + clock * 0.7 + i + 0.6) * 75, y + Math.sin(i * 2 + clock) * 30);
    paper(p, c, 6);
  });
  g.globalAlpha = 1;
}
function bun(x, y, hue) {                       // 찐빵 열기구
  at(x, y + Math.sin(clock + x) * 12, 1, Math.sin(clock * 0.7 + x) * 0.05, () => {
    line("M-34 60L-20 118M34 60L20 118", "#6b4a35", 4);
    paper("M-96 30Q-104-74 0-84Q104-74 96 30Q60 72 0 72T-96 30z", hue);
    line("M0-82Q-8-56-34-48M0-82Q8-56 34-48M0-82V-50", "#c99f77", 5);
    paper("M-26 112H26L20 150H-20z", "#a8643b");
    flat(disc(-26, 6, 5), INK); flat(disc(26, 6, 5), INK); line("M-8 16q8 8 16 0", INK, 4);
  });
}
function moon(x, y) {
  at(x, y, 1, 0, () => {
    paper(disc(0, 0, 330), "#ffe9a8", 12);
    for (const [a, b, r] of [[-120, 40, 52], [60, 130, 74], [150, -40, 36], [-40, -90, 28], [-190, -90, 24]]) { flat(disc(a, b, r), "#f0cf7c"); flat(disc(a + 5, b + 7, r - 7), "#f7dc93"); }
    const swing = Math.max(0, Math.sin(clock * 4));
    paper("M-38-322H58L44-384H-24z", "#a8643b"); flat("M-24-384H44L40-394H-20z", "#fff6e2");
    for (const s of [-1, 1]) at(10 + s * 120, -350, 1, 0, () => {                 // 토끼 두 마리
      g.scale(s, 1);
      paper("M-6-66Q-26-134-8-140T12-66zM18-64Q14-132 32-134T34-60z", "#fffaf2", 3);
      paper("M-34 46Q-40-14-16-28Q-34-74 12-78T44-28Q56 0 48 46z", "#fffaf2");
      flat(disc(-8, -50, 5), INK); flat(disc(-22, -38, 6), "#ffb3c4");
      at(-20, 0, 1, (s === 1 ? swing : 1 - swing) * 0.7, () => { line("M8 6L-84-34", "#8a5a33", 9); paper("M-104-62H-72V-4H-104z", "#c98a4e", 3); });
    });
  });
}
function saturn(x, y) {
  at(x, y, 1, -0.28, () => {
    const ring = (from, to) => {
      g.save(); g.scale(1, 0.3);
      for (const [r, c, w] of [[430, "#241327", 150], [392, "#4a2c4d", 4], [430, "#4a2c4d", 4], [468, "#4a2c4d", 4]]) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = "butt"; g.beginPath(); g.arc(0, 0, r, from, to); g.stroke(); }
      g.strokeStyle = "rgba(255,240,200,.45)"; g.lineWidth = 118;
      for (const a of [0, Math.PI]) { const m = (clock * 1.4 + a) % (Math.PI * 2); if (m > from && m + 0.16 < to) { g.beginPath(); g.arc(0, 0, 430, m, m + 0.16); g.stroke(); } }
      g.restore();
    };
    ring(Math.PI, Math.PI * 2);
    paper(disc(0, 0, 250), "#f4b63a", 10);
    line("M-226-90Q0-30 226-92M-246 10Q0 74 246 8M-206 132Q0 184 206 130", "#e08a3a", 24);
    flat(disc(-70, -40, 13), INK); flat(disc(70, -40, 13), INK); line("M-24-14q24 24 48 0", INK, 9);
    paper("M-120-210Q-150-300-60-292L60-292Q150-300 120-210L96-206Q110-262 50-264H-50Q-110-262-96-206z", "#1f9c86", 4);   // 헤드폰
    ring(0, Math.PI);
  });
  for (let i = 0; i < 6; i++) {                  // 떠다니는 음표
    const t = (clock * 0.22 + i / 6) % 1;
    g.globalAlpha = Math.sin(t * Math.PI);
    at(x - 260 + i * 110 + Math.sin(clock * 2 + i) * 20, y - 180 - t * 330, 1, Math.sin(clock * 2 + i) * 0.3, () => { paper("M-14 20A13 10 0 1 0 6 24V-26L34-34V8A13 10 0 1 0 42 14V-52L-2-40V14z", "#fff3dc", 3); });
  }
  g.globalAlpha = 1;
}
function home(y) {
  for (let i = 0; i < 9; i++) at(W * (i + 0.5) / 9, y + 40 + (i % 2) * 40, 1.15, 0, () => cloud(i % 3 === 1 ? 1 : 2));
  paper(`M${W / 2 - 330} ${y + 10}V${y - 330}H${W / 2 - 290}V${y + 10}zM${W / 2 + 290} ${y + 10}V${y - 330}H${W / 2 + 330}V${y + 10}z`, "#e8446d");
  paper(`M${W / 2 - 370} ${y - 310}Q${W / 2} ${y - 400} ${W / 2 + 370} ${y - 310}V${y - 400}Q${W / 2} ${y - 490} ${W / 2 - 370} ${y - 400}z`, "#f4b63a", 8);
  words("별나라에 어서 와!", W / 2, y - 388, 44, INK);
  const hop = n => arrived ? Math.abs(Math.sin(clock * 5 + n)) * 34 : 0;
  drawStar(W / 2 - 210, y - 60 - hop(0), 82, "#ffb03b"); drawStar(W / 2 + 210, y - 50 - hop(1), 74, "#ff9fb2");
  [[-480, 46, "#8fe3a8"], [-590, 38, "#ffd34d"], [470, 44, "#8fd0f2"], [580, 36, "#ffd34d"]].forEach(([x, r, c], i) => drawStar(W / 2 + x, y - 20 - hop(i), r, c));
}

/* 별사탕과 종이 조각 */
let candies = [], bits = [];
const CANDY_COLORS = ["#ff8fab", "#ffd34d", "#8fe3a8", "#8fd0f2", "#fffaf0"];
function buildCandy() {
  candies = [];
  for (let w = 900; w < WORLD() - 500; w += 210) candies.push({ x: (Math.random() - 0.5) * 760, w: w + Math.random() * 90, c: pick(CANDY_COLORS), pull: 0 });
}
function drawCandy(pos, dt) {
  const reach = 70 + attention * 3.4;            // 집중할수록 멀리 있는 별사탕까지 끌려온다
  candies = candies.filter(c => {
    const y = ROCKET_Y - (c.w - pos);
    if (y < -60) return true;
    if (y > H + 60) return false;
    if (state === "running" && Math.abs(c.x) < reach && y > 330 && y < 720) c.pull += dt * 3.2;
    if (c.pull >= 1) { candy++; note(880 + Math.random() * 500, 0, 0.18, "sine", 0.06); return false; }
    const t = c.pull ** 2;
    at(W / 2 + c.x * (1 - t), y + (ROCKET_Y - y) * t, 1.15 - t * 0.5, clock + c.x, () => paper(CANDY, c.c, 3));
    return true;
  });
}
function throwBits(x, y, count, make) { for (let i = 0; i < count; i++) bits.push({ x, y, vx: (Math.random() - 0.5) * 900, vy: -Math.random() * 700 - 60, turn: Math.random() * 6, spin: (Math.random() - 0.5) * 9, life: 2.2, ...make(i) }); }
const confetti = () => ({ kind: "bit", c: pick(CANDY_COLORS) });
function celebrate() { for (const x of [0.2, 0.5, 0.8]) throwBits(W * x, 420, 40, confetti); }
const POPCORN = "M-15 5Q-28-8-12-16Q-8-32 6-22Q26-24 20-6Q30 12 12 14Q0 26-15 5z";
function drawBits(dt) {
  bits = bits.filter(b => (b.life -= dt) > 0);
  for (const b of bits) {
    b.vy += 900 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.turn += b.spin * dt;
    g.globalAlpha = Math.min(1, b.life * 2);
    at(b.x, b.y, 1, b.turn, () => b.kind === "popcorn" ? (paper(POPCORN, "#fff6d8", 3), flat(disc(2, -2, 5), "#f4b63a")) : b.kind === "candy" ? paper(CANDY, b.c, 3) : flat("M-8-5H8V5H-8z", b.c));
  }
  for (const d of milkDrops) { d.life -= dt * 1.5; d.x += d.vx * dt; d.y += (180 + power * 300) * dt; g.globalAlpha = clamp(d.life, 0, 1); flat(disc(d.x, d.y, d.r), "#fffaf0"); }
  while (milkDrops[0]?.life <= 0) milkDrops.shift();
  g.globalAlpha = 1;
}

/* 돌발 미션 그림. 0에서 1로 나타나고, 끝나면 사라진다 */
function setupMission(m) {
  const n = { e1: 7, e4: 34, e5: 16 }[m.id] ?? 0;
  for (let i = 0; i < n; i++) m.items.push({ a: i / n * Math.PI * 2, x: (Math.random() - 0.5) * 900, y: Math.random() * H, r: 0.7 + Math.random() * 0.6, c: pick(CANDY_COLORS) });
}
const rockPlace = (r, i, inn) => [W / 2 + Math.cos(r.a + clock * 0.25) * 330, 330 + Math.sin(r.a * 2 + clock) * 80 - (1 - inn) * 600 + (i % 2) * 50];
function burstMission(m, won) {
  if (m.id === "e1" && won) m.items.forEach((r, i) => { const [x, y] = rockPlace(r, i, 1); throwBits(x, y, 9, () => ({ kind: "popcorn" })); });
  if (m.id === "e3" && won) throwBits(W / 2 + 40, 190, 40, () => ({ kind: "candy", c: pick(CANDY_COLORS), vx: (Math.random() - 0.5) * 600 }));
  if (m.id === "e4" || m.id === "e2") throwBits(W / 2, 420, won ? 40 : 0, m.id === "e4" ? () => ({ kind: "candy", c: pick(CANDY_COLORS) }) : confetti);
}
function drawMission(dt) {
  const m = mission;
  if (!m) return;
  const inn = 1 - (1 - clamp((clock - m.born) / 1.4, 0, 1)) ** 3, done = m.ended ? clamp((clock - m.ended) / 2.4, 0, 1) : 0, won = m.step === "won";
  if (m.id === "e1" && !won) m.items.forEach((r, i) => {
    let [x, y] = rockPlace(r, i, inn);
    if (done) { x += (x - W / 2) * done * 2; y += done * 900; }
    at(x, y, r.r, r.a + clock * 0.8, () => stamp("rock", 180, 180, () => { paper("M-60 10Q-66-40-20-58Q34-66 58-24Q70 34 24 56Q-40 66-60 10z", "#7c5566"); flat(disc(-18, -12, 14), "#5f3d50"); flat(disc(24, 16, 10), "#5f3d50"); flat(disc(14, -32, 6), "#5f3d50"); }));
    line(`M${x - 30} ${y - 74}l-14-46M${x + 20} ${y - 78}l-6-60`, "rgba(255,243,220,.5)", 6);
  });
  if (m.id === "e2") at(W / 2 + 300 + Math.sin(clock * 1.3) * 26 + (won ? done ** 2 * 1300 : 0), 330 - (1 - inn) * 520 - (m.step === "lost" ? done ** 2 * 700 : 0), 1.1, Math.sin(clock * 2) * 0.05, () => {
    paper("M-78 10Q-84-104 0-108T78 10z", "#bfeadf"); paper("M-52 8Q-60-80 0-84T52 8z", "#7ac74f");
    const shut = won || clock % 2.6 < 0.1;
    [[-28, -34], [0, -58], [28, -34]].forEach(([x, y]) => { if (shut) line(`M${x - 11} ${y}h22`, INK, 5); else { flat(disc(x, y, 15), "#fff"); flat(disc(x + Math.sin(clock) * 2, y + 5, 8), INK); } });
    line(m.step === "lost" ? "M-16-12q16 16 32 0" : "M-10-8h20", INK, 5);
    paper("M-150 22Q-120-14 0-14T150 22Q110 58 0 58T-150 22z", "#8a62c4");
    for (let i = -2; i <= 2; i++) flat(disc(i * 52, 24 - Math.abs(i) * 3, 10), (Math.floor(clock * 4) + i) % 2 ? "#ffd34d" : "#ff8fab");
  });
  if (m.id === "e3") at(W / 2 + 190 + (1 - inn) * 1100 - done ** 2 * 1300, 300 + Math.sin(clock * 0.9) * 14, 1.25, Math.sin(clock * 0.9) * 0.03, () => {
    whale("#4a5fb0", "#c9d6f7", m.step !== "lost" || done > 0.55);
    if (m.step !== "lost") for (let i = 0; i < 3; i++) { const t = (clock * 0.4 + i / 3) % 1; g.globalAlpha = 1 - t; words("Z", -210 - t * 70, -70 - t * 110, 34 + t * 34, "#fff3dc"); }
    g.globalAlpha = 1;
  });
  if (m.id === "e4") for (const c of m.items) {
    c.y += (420 + c.r * 200) * dt;
    if (c.y > H + 40) c.y = -40;
    const pull = m.step === "play" ? attention / 100 * clamp((c.y - 200) / 400, 0, 1) : 0;
    g.globalAlpha = inn * (1 - done);
    at(W / 2 + c.x * (1 - pull), c.y, c.r * 1.5, clock * 2 + c.x, () => paper(CANDY, c.c, 3));
  }
  if (m.id === "e5" && !(m.step === "lost" && done > 0.12)) for (const c of m.items) {
    c.y -= (60 + c.r * 50) * dt;
    if (c.y < -80) c.y = H + 80;
    g.globalAlpha = inn * (1 - done) * 0.85;
    at(W / 2 + c.x * 1.2 + Math.sin(clock + c.a) * 30, c.y, c.r * 1.3, 0, () => { flat(disc(0, 0, 44), "rgba(190,240,255,.28)"); g.strokeStyle = "#e6fbff"; g.lineWidth = 4; g.stroke(disc(0, 0, 44)); line("M-26-14Q-20-28-6-31", "#fff", 6); });
  }
  g.globalAlpha = 1;
}

/* 종이 결: 작은 점무늬 하나를 전체에 깔아 준다 */
const grain = (() => {
  const c = document.createElement("canvas");
  c.width = c.height = 160;
  const x = c.getContext("2d"), d = x.createImageData(160, 160);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() < 0.5 ? 0 : 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = Math.random() * 16; }
  x.putImageData(d, 0, 0);
  return main.createPattern(c, "repeat");
})();

function drawScene(dt) {
  clock += dt;
  shownKm += (km - shownKm) * Math.min(1, dt * 6);
  if (state === "ready" && shownKm > 60) shownKm = km;
  const p = clamp(shownKm / goalKm, 0, 1), pos = p * WORLD();
  const wanted = state === "countdown" ? 0.18 : state === "running" && !waiting && !falling ? 0.35 + attention / 100 * 0.95 + (bonusKm > 0 ? 0.5 : 0) : 0;
  power += (wanted - power) * Math.min(1, dt * 6);
  // 추락할 때는 코를 아래로 하고 빙글, 떨어진 뒤에는 옥상에 드러눕는다
  const lean = falling ? 2.7 + Math.sin(clock * 7) * 0.25 : crashed ? (landed ? 1.42 : 2.7) : Math.sin(clock * 1.7) * 0.045 * Math.min(1, power * 2);
  tilt += (lean - tilt) * Math.min(1, dt * (falling || crashed ? 5 : 9));
  if (crashed && !landed && pos < 60) {
    landed = true;
    shake = 1;
    note(90, 0, 0.5, "square", 0.2, master, 35);
    throwBits(W / 2, ROCKET_Y + 60, 34, confetti);
    for (let i = 0; i < 14; i++) smoke.push({ x: W / 2 + (Math.random() - 0.5) * 260, y: ROCKET_Y + 120, vx: (Math.random() - 0.5) * 260, vy: -40, r: 34, life: 1.3 });
  }
  if ((falling || (crashed && state === "ending")) && dt && Math.random() < 0.6) smoke.push({ x: W / 2 + (Math.random() - 0.5) * 60, y: ROCKET_Y - (falling ? 60 : -60), vx: (Math.random() - 0.5) * 60, vy: falling ? -500 : -110, r: 16 + Math.random() * 16, life: 1 });
  shake = Math.max(0, shake - dt * 1.1);

  g = main;
  g.setTransform(canvas.height / H, 0, 0, canvas.height / H, 0, 0);
  if (shake && !calm) g.translate((Math.random() - 0.5) * 22 * shake, (Math.random() - 0.5) * 22 * shake);
  drawSky(p);
  const y = part => ROCKET_Y - (part * WORLD() - pos), seen = (v, r) => v > -r && v < H + r, cx = W / 2;

  aurora(clamp(1 - Math.abs(p - 0.345) / 0.085, 0, 1));
  if (seen(y(0.29), 200)) bun(cx - 420, y(0.29), "#fff1dc");
  if (seen(y(0.36), 200)) bun(cx + 400, y(0.36), "#f7c7a0");
  if (seen(y(0.41), 200)) bun(cx - 330, y(0.41), "#d9a066");
  if (seen(y(0.52), 800)) moon(cx + 430, y(0.52));
  if (seen(y(0.76), 800)) saturn(cx - 330, y(0.76));
  if (seen(y(1) + 160, 700)) home(y(1) + 160);
  for (const c of clouds) if (c.far && seen(y(c.p), 200)) at((c.x * 1.2 - 0.1) * W + Math.sin(clock * 0.2 + c.p * 90) * 30, y(c.p), c.s, 0, () => cloud(c.far));
  if (seen(y(0.15), 260)) at(cx + 520 - ((p - 0.09) * 9000), y(0.15), 1.05, Math.sin(clock) * 0.04, () => whale("#fffaf2", "#ffdfe2", false));
  if (pos < 1500) at(cx, pos, 1, 0, city);

  drawCandy(pos, dt);
  drawMission(dt);
  const lift = state === "running" ? 0 : Math.sin(clock * 3) * (state === "ending" ? 14 : 0);
  drawBits(dt);
  smoke = smoke.filter(s => (s.life -= dt) > 0);
  for (const s of smoke) { s.x += s.vx * dt; s.y += s.vy * dt; g.globalAlpha = clamp(s.life, 0, 0.85); flat(disc(s.x, s.y, s.r * (1.7 - s.life * 0.7)), "#cdbfd0"); }
  g.globalAlpha = 1;
  drawRocket(cx, ROCKET_Y + (crashed ? (landed ? 62 : 0) : lift + (pos < 1 ? -18 : 0)));
  for (const c of clouds) if (!c.far && seen(y(c.p), 260)) { g.globalAlpha = 0.94; at((c.x < 0.5 ? c.x * 0.42 : 0.62 + c.x * 0.4) * W, y(c.p), c.s * 1.35, 0, () => cloud(0)); g.globalAlpha = 1; }
  if (p > 0.03 && state === "running") {
    g.globalAlpha = clamp(power - 0.5, 0, 0.6);
    for (let i = 0; i < 9; i++) { const v = (i * 173 + clock * (900 + power * 700)) % (H + 200) - 100, x = (i * 0.618 % 1) * W; line(`M${x} ${v}v70`, "#fff3dc", 5); }
    g.globalAlpha = 1;
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = grain;
  g.fillRect(0, 0, canvas.width, canvas.height);
  if (talking) drawFace();
}
