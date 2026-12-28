const $ = id => document.getElementById(id);
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const pick = list => list[Math.floor(Math.random() * list.length)];
const shuffle = list => list.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ═══ 1. 게임 규칙 숫자 ═══ */
const TICK = 100;               // 0.1초마다 한 번 계산
const HOLD_TICKS = 15;          // 발사 집중도를 1.5초 유지하면 카운트다운 시작
const GOAL_KM = 2500;           // 60초 경기에서 별나라까지의 거리
const NEXT_SECONDS = 12;        // 결과 창이 저절로 닫히는 시간
const BAD_SIGNAL = 50;          // poor_signal이 이 값 이상이면 "이마 밀착 필요"
const RETRY_MS = 2000, STALE_MS = 3000, SEARCH_MS = 12000;
const DIRECT = location.protocol !== "http:";    // 파일을 바로 연 경우: 브라우저가 헤드밴드와 직접 통신한다
const WS_URL = "ws://" + location.host + "/ws";  // 실행 프로그램으로 연 경우: 프로그램이 값을 보내 준다

const PLACES = [                // at: 전체 거리에서의 위치(0~1)
  { at: 0,    name: "옥상" },
  { at: 0.10, name: "구름 바다", say: ["z1a", "z1b"] },
  { at: 0.27, name: "오로라",    say: ["z2a", "z2b"] },
  { at: 0.48, name: "달토끼",    say: ["z3a", "z3b"] },
  { at: 0.71, name: "토성 레코드", say: ["z4a", "z4b"] },
  { at: 1,    name: "별나라" }
];
const GRADES = [
  { min: 1,    name: "별나라 명예 시민", message: "별콩이를 집까지 데려다줬어요!", say: "home2" },
  { min: 0.71, name: "토성 단골손님",    message: "별나라가 바로 코앞이었어요.",   say: "end3" },
  { min: 0.27, name: "달빛 여행자",      message: "하늘 높이 멋지게 날았어요.",     say: "end2" },
  { min: 0,    name: "구름 산책가",      message: "첫 비행 성공! 다음엔 더 멀리 가 봐요.", say: "end1" }
];
// 돌발 미션: focus는 집중을 올리고, relax는 마음을 편하게 하면 성공
const MISSIONS = {
  e1: { kind: "focus", title: "운석을 팝콘으로!" },
  e2: { kind: "focus", title: "외계인과 눈싸움!" },
  e3: { kind: "relax", title: "쉿, 살금살금" },
  e4: { kind: "focus", title: "별사탕 소나기!" },
  e5: { kind: "relax", title: "비눗방울 둥실둥실" }
};
const SLIP_TICKS = 10;          // 집중이 발사 집중도보다 1초 넘게 낮으면 추락하기 시작한다
const MISSION_TICKS = 70, MISSION_NEED = 25;     // 7초 안에 합쳐서 2.5초 동안 목표를 넘기면 성공

/* ═══ 2. 저장하기 ═══ */
const memory = {};
function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return memory[key] ?? fallback; }
}
function save(key, value) {
  memory[key] = value;
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* 저장이 막혀도 게임은 계속 */ }
}
const settings = { target: 5, power: 1, seconds: 60, music: true, sound: true, ...load("brainRocket2.settings", {}) };
const saveSettings = () => save("brainRocket2.settings", settings);

/* ═══ 3. 게임 상태 ═══ */
let mode = "test";              // "test" 또는 "real"
let state = "ready";            // ready → countdown → running ⇄ paused → ending → finished → ready
let phase = 0;                  // 지금 상태가 된 뒤 지난 시간(0.1초)
let round = 0, goalKm = GOAL_KM, roundTicks = 600;
let km = 0, bonusKm = 0, candy = 0, ticksLeft = 600, place = 0;
let holdTicks = 0, slipTicks = 0, waiting = 0, lowTicks = 0, highTicks = 0, cheerRest = 0, quietTicks = 0;
let focusSum = 0, focusCount = 0, arrived = false, result = null;
let falling = false, underTicks = 0, fallSpeed = 0, safeTicks = 0, crashed = false, peakKm = 0, topPlace = 0;
let mission = null, missionPlan = [], jokes = [];

/* ═══ 4. 뇌파 값 받기 ═══ */
let recent = [], attention = 0, meditation = 0;
let slowAtt = 0, slowMed = 0;   // 최근 몇 초의 평균. 미션 목표를 사람마다 알맞게 정할 때 쓴다
function addSample(att, med) {
  recent.push([att, med]);
  if (recent.length > 3) recent.shift();
  attention = recent.reduce((s, v) => s + v[0], 0) / recent.length;
  meditation = recent.reduce((s, v) => s + v[1], 0) / recent.length;
}
function clearSamples() { recent = []; attention = meditation = 0; }

let simTime = 0;
function readTestInput() {
  if ($("autoCheck").checked) {
    simTime += TICK / 1000;
    setSlider("att", 58 + 20 * Math.sin(simTime / 2.6) + 9 * Math.sin(simTime * 1.7));
    setSlider("med", 52 + 18 * Math.sin(simTime / 3.7 + 2) + 6 * Math.sin(simTime * 1.1));
  }
  addSample(Number($("attSlider").value), Number($("medSlider").value));
}
function setSlider(name, value) {
  $(name + "Slider").value = Math.round(clamp(value, 0, 100));
  $(name + "Out").value = $(name + "Slider").value;
}

@@CONN@@

/* ═══ 5. 이야기 소리와 자막 ═══ */
const LINES = JSON.parse($("lineData").textContent);          // 이름: [누가, 자막, 길이(초), mp3]
const WHO = { S: "아기 별 별콩이", T: "부엉이 관제사" };
let ac = null, master, musicBus, voice = null;
const clips = {};
let queue = [], talking = null, talkEnd = 0;

const audible = () => ac?.state === "running" && settings.sound;
async function startAudio() {                   // 브라우저는 보통 키나 화면을 한 번 눌러야 소리를 허락한다
  if (ac) { if (ac.state === "suspended") ac.resume().catch(() => {}); return; }
  try {
    ac = new AudioContext();
    master = ac.createGain();
    master.gain.value = settings.sound ? 1 : 0;
    master.connect(ac.destination);
    musicBus = ac.createGain();
    musicBus.connect(master);
  } catch { ac = null; return; }
  for (const id in LINES) {
    const raw = Uint8Array.from(atob(LINES[id][3]), c => c.charCodeAt(0));
    try { clips[id] = await ac.decodeAudioData(raw.buffer); } catch { /* 자막만 나온다 */ }
  }
}
// level 2: 하던 말을 끊고 바로, 1: 차례를 기다림, 0: 조용할 때만
function say(id, level = 1) {
  if (level === 0 && (talking || queue.length)) return;
  if (level === 2) { queue = []; stopTalking(); }
  if (queue.length < 2) queue.push({ id, time: performance.now() });
  runTalk();
}
function stopTalking() {
  try { voice?.stop(); } catch { /* 이미 끝남 */ }
  voice = null; talking = null; talkEnd = 0;
}
function runTalk() {
  const now = performance.now();
  if (talking && now < talkEnd) return;
  if (talking) { talking = null; voice = null; }
  queue = queue.filter(q => now - q.time < 7000);              // 늦은 말은 버린다
  const next = queue.shift();
  $("talk").classList.toggle("quiet", !next);
  if (!next) return;
  const [who, text, length] = LINES[next.id];
  talking = { who };
  talkEnd = now + length * 1000 + (length < 1 ? 250 : 450);
  quietTicks = 0;
  $("talkWho").textContent = WHO[who];
  $("talkText").textContent = text;
  if (audible() && clips[next.id]) {
    voice = ac.createBufferSource();
    voice.buffer = clips[next.id];
    voice.connect(master);
    voice.start();
  }
}

/* 효과음과 배경 음악은 계산해서 만든다 */
function note(freq, delay = 0, length = 0.3, type = "triangle", volume = 0.12, bus = master, slide = 0) {
  if (!audible()) return;
  const t = ac.currentTime + delay, osc = ac.createOscillator(), gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(slide, t + length);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(bus);
  osc.start(t);
  osc.stop(t + length + 0.05);
}
function whoosh(length = 1.4, volume = 0.3) {
  if (!audible()) return;
  const buffer = ac.createBuffer(1, ac.sampleRate * length, ac.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const source = ac.createBufferSource(), filter = ac.createBiquadFilter(), gain = ac.createGain();
  source.buffer = buffer;
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(250, ac.currentTime);
  filter.frequency.linearRampToValueAtTime(1800, ac.currentTime + length);
  gain.gain.value = volume;
  source.connect(filter).connect(gain).connect(master);
  source.start();
}
const chime = (...f) => f.forEach((v, i) => note(v, i * 0.09, 0.4));
const popSound = () => { for (let i = 0; i < 7; i++) note(300 + Math.random() * 500, i * 0.05 + Math.random() * 0.03, 0.08, "square", 0.05, master, 900); };

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16], ROOTS = [262, 294, 247, 220, 196, 330];
let beat = 0, nextBeat = 0, step = 2;
function playMusic() {                          // 오르골처럼 한 음씩. 장소마다 음높이가 바뀐다
  if (!audible()) { nextBeat = 0; return; }
  musicBus.gain.setTargetAtTime(settings.music && state !== "paused" ? (talking ? 0.35 : 1) : 0, ac.currentTime, 0.15);
  if (ac.currentTime < nextBeat - 0.1) return;
  if (nextBeat < ac.currentTime) nextBeat = ac.currentTime + 0.05;
  const root = ROOTS[place], delay = nextBeat - ac.currentTime;
  step = clamp(step + pick([-2, -1, 1, 1, 2, -1]), 0, 7);
  if (beat % 8 === 0) { note(root / 2, delay, 1.6, "sine", 0.09, musicBus); note(root * 0.75, delay, 1.6, "sine", 0.05, musicBus); }
  if (beat % 4 !== 3) note(root * 2 * 2 ** (SCALE[step] / 12), delay, 0.7, "sine", 0.055, musicBus);
  beat++;
  nextBeat += state === "running" ? 0.27 : 0.4;
}

/* ═══ 6. 게임 진행 ═══ */
function go(next) { state = next; phase = 0; updateButtons(); }

function resetGame(first = false) {
  if ($("resultDialog").open) $("resultDialog").close();
  mission = null;
  km = bonusKm = candy = holdTicks = waiting = lowTicks = highTicks = cheerRest = focusSum = focusCount = place = 0;
  arrived = falling = crashed = landed = false;
  underTicks = fallSpeed = safeTicks = peakKm = topPlace = 0;
  goalKm = GOAL_KM * settings.seconds / 60;
  ticksLeft = roundTicks = settings.seconds * 10;
  jokes = shuffle(["j1", "j2", "j3", "j4", "j5", "j6"]);
  const plan = shuffle(["e1", "e2", "e4"]).slice(0, 2);
  plan.splice(Math.floor(Math.random() * 3), 0, pick(["e3", "e5"]));     // 편안해지는 미션은 꼭 하나 넣는다
  missionPlan = plan.map((id, i) => ({ id, at: roundTicks * [0.2, 0.45, 0.7][i] }));
  // 연습 모드에서는 값을 0으로 돌려, 사람이 다시 움직일 때 다음 판이 시작되게 한다
  if (!first && mode === "test" && !$("autoCheck").checked) { setSlider("att", 0); clearSamples(); }
  buildCandy();
  go("ready");
  queue = []; stopTalking();
  if (round === 0) { say("r1"); say("r2"); } else say(pick(["r3", "r4"]));
  showRecords();
}

const busy = () => !$("panel").hidden || document.hidden;      // 설정을 보는 동안에는 발사하지 않는다

function gameTick() {
  if (mode === "test") readTestInput();
  phase++;
  runTalk();
  const signal = getSignal();
  if (signal.ready) { slowAtt += (attention - slowAtt) * 0.03; slowMed += (meditation - slowMed) * 0.03; }
  const enough = signal.ready && attention >= settings.target;

  if (state === "ready") {
    holdTicks = enough && !busy() ? holdTicks + 1 : 0;
    if (holdTicks >= HOLD_TICKS && phase >= (round ? 35 : 68)) { go("countdown"); slipTicks = 0; }
  } else if (state === "countdown") {
    slipTicks = enough && !busy() ? 0 : slipTicks + 1;
    if (slipTicks > 5) { holdTicks = 0; go("ready"); phase = 60; $("count").replaceChildren(); say("a1", 2); return; }
    const n = { 1: 3, 11: 2, 21: 1 }[phase];
    if (n) { showCount(n); say("c" + n, 2); note(440, 0, 0.2, "square", 0.04); }
    if (phase === 31) launch();
  } else if (state === "running") runTick(signal);
  else if (state === "ending" && phase >= (arrived ? 85 : 55)) showResult();
}

function showCount(text) {
  const span = document.createElement("span");
  span.textContent = text;
  $("count").replaceChildren(span);
}
function launch() {
  round++;
  go("running");
  showCount("발사!");
  setTimeout(() => $("count").replaceChildren(), 900);
  say("c0", 2);
  say(pick(["l1", "l2", "l3"]));
  whoosh();
  shake = 1;
  slowAtt = attention; slowMed = meditation;
  safeTicks = 20;                               // 출발하고 2초 동안은 추락하지 않는다
}

function runTick(signal) {
  // 신호가 나쁘면 시간과 거리를 함께 멈춰서 억울하지 않게 한다
  if (!signal.ready) {
    if (++waiting === 12) say("off", 2);
    return;
  }
  if (waiting >= 12) say("on", 2);
  waiting = 0;

  // 핵심 규칙: 집중할수록 빠르다. 발사 집중도보다 낮아지면 추락하고, 떨어지는 동안 다시 집중하면 살아난다
  const calmTime = mission?.kind === "relax";   // 마음을 편하게 하는 미션에서는 집중이 낮아도 추락하지 않는다
  if (calmTime) safeTicks = 30;                 // 미션이 끝난 뒤 다시 집중할 3초도 준다
  else if (safeTicks > 0) safeTicks--;
  if (attention >= settings.target) {
    if (falling) recover();
    underTicks = 0;
    km += (0.6 + attention * 0.055) * settings.power;
  } else if (safeTicks > 0) km += 0.6;          // 추락하지 않는 동안에는 천천히 떠간다
  else if (++underTicks > SLIP_TICKS) {
    if (!falling) startFall();
    fallSpeed += goalKm / GOAL_KM;
    km -= fallSpeed;
    if (km <= 0) { km = 0; crashed = true; finishGame(); return; }
  }
  if (bonusKm > 0 && !falling) { const push = Math.min(bonusKm, 6); km += push; bonusKm -= push; }
  km = Math.min(km, goalKm);
  peakKm = Math.max(peakKm, km);
  focusSum += attention;
  focusCount++;
  ticksLeft--;
  quietTicks++;
  cheerRest--;

  place = PLACES.findLastIndex(p => km >= p.at * goalKm);
  if (place > topPlace) {                       // 처음 도착한 곳만 소개한다
    topPlace = place;
    const next = PLACES[place];
    if (next.say) { say(pick(next.say), mission ? 0 : 1); chime(523, 659, 784, 1047); }
  }
  if (km >= goalKm) { arrived = true; finishGame(); return; }

  runMission();
  if (!mission && !falling) {
    lowTicks = attention < Math.max(settings.target, 20) ? lowTicks + 1 : 0;
    highTicks = attention >= 75 ? highTicks + 1 : 0;
    if (cheerRest <= 0 && lowTicks > 25) { say(pick(["lo1", "lo2"]), 0); cheerRest = 150; }
    else if (cheerRest <= 0 && highTicks > 15) { say(pick(["hi1", "hi2"]), 0); cheerRest = 150; }
    else if (quietTicks > 45 && !(missionPlan.length && roundTicks - ticksLeft > missionPlan[0].at - 45) && jokes.length && ticksLeft > 130) say(jokes.pop(), 0);
  }
  if (ticksLeft === roundTicks / 2) say("half", 0);
  if (ticksLeft === 100) say("ten", 1);
  if (ticksLeft <= 0) finishGame();
}

function startFall() {
  falling = true;
  fallSpeed = 0;
  say(pick(["w1", "w2"]), 2);
  note(900, 0, 1.6, "sawtooth", 0.06, master, 140);
}
function recover() {
  falling = false;
  say(pick(["rc1", "rc2"]), 2);
  whoosh(0.8, 0.25);
  chime(392, 523, 659);
}

function runMission() {
  if (!mission) {
    if (falling) return;
    const elapsed = roundTicks - ticksLeft;
    if (missionPlan.length && elapsed >= missionPlan[0].at && ticksLeft > 110) startMission(missionPlan.shift().id);
    return;
  }
  const m = mission;
  m.ticks++;
  if (m.step === "intro" && m.ticks >= 25) { m.step = "play"; m.ticks = 0; }
  else if (m.step === "play") {
    const value = m.kind === "focus" ? attention : meditation;
    if (value >= m.goal) m.score++;
    if (m.score >= MISSION_NEED) endMission(true);
    else if (m.ticks >= MISSION_TICKS) endMission(false);
  } else if (m.step === "won" || m.step === "lost") { if (m.ticks >= 28) mission = null; }
}
function startMission(id) {
  const { kind, title } = MISSIONS[id];
  // 목표는 그 사람의 최근 평균보다 조금 높게 정한다. 그래서 누구나 도전할 만하다
  const base = kind === "focus" ? slowAtt + 5 : slowMed + 4;
  mission = { id, kind, title, goal: Math.max(kind === "focus" ? settings.target : 0, Math.round(clamp(base, 10, 65))), step: "intro", ticks: 0, score: 0, born: clock, items: [] };
  setupMission(mission);
  say(id, 2);
  chime(kind === "focus" ? 392 : 523, kind === "focus" ? 523 : 392);
}
function endMission(won) {
  mission.step = won ? "won" : "lost";
  mission.ticks = 0;
  mission.ended = clock;
  say(mission.id + (won ? "w" : "l"), 2);
  if (won) { bonusKm += goalKm * 0.05; candy += 10; chime(523, 659, 784, 1047, 1319); if (mission.id === "e1") popSound(); }
  else { note(220, 0, 0.35, "triangle", 0.12, master, 110); shake = Math.max(shake, 0.5); }
  burstMission(mission, won);
}

function finishGame() {
  mission = null;
  falling = false;
  const part = arrived ? 1 : peakKm / goalKm;
  const left = Math.ceil(ticksLeft / 10);
  result = {
    name: $("nameInput").value.trim() || "탑승자", km: Math.floor(peakKm), candy, avg: Math.round(focusSum / Math.max(1, focusCount)),
    score: Math.floor(peakKm) + candy * 10 + (arrived ? left * 20 : 0),
    grade: crashed ? { name: "옥상 불시착", message: `집중이 ${settings.target} 아래로 떨어져 추락했어요. 다시 도전해 봐요!` } : GRADES.find(g => part >= g.min)
  };
  go("ending");
  if (arrived) { place = 5; say("home1", 2); say("home2"); chime(523, 659, 784, 1047, 1319, 1568); celebrate(); }
  else if (crashed) say(pick(["cr1", "cr2"]), 2);
  else { say(result.grade.say, 2); chime(784, 659, 784, 1047); }
}
let nextTimer = 0;
function showResult() {
  go("finished");
  const isTop = addRecord(result);
  $("resultName").textContent = result.name + " 님";
  $("gradeText").textContent = result.grade.name;
  $("gradeMessage").textContent = result.grade.message;
  $("resultScore").textContent = result.score.toLocaleString();
  $("resultAlt").textContent = result.km.toLocaleString() + "km";
  $("resultCandy").textContent = result.candy + "개";
  $("resultAvg").textContent = result.avg;
  showRecords(isTop ? result : null);
  $("resultDialog").showModal();
  countDown(NEXT_SECONDS);
}
function countDown(left) {
  clearTimeout(nextTimer);
  if (left <= 0) { $("resultDialog").close(); return; }
  $("nextText").textContent = `${left}초 뒤에 저절로 다음 비행을 준비해요`;
  nextTimer = setTimeout(countDown, 1000, left - 1);
}

let hiddenPause = false;        // 다른 탭이나 설정 때문에 저절로 멈춘 것인가?
function togglePause() {
  hiddenPause = false;
  if (state === "running") { state = "paused"; stopTalking(); queue = []; $("talk").classList.add("quiet"); }
  else if (state === "paused") state = "running";
  updateButtons();
}
function pauseWhile(away) {
  if (away && state === "running") { togglePause(); hiddenPause = true; }
  else if (!away && !busy() && state === "paused" && hiddenPause) togglePause();
}

/* ═══ 7. 오늘 TOP 3 ═══ */
function today() { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }
function loadRecords() {
  const saved = load("brainRocket2.records", null);
  return saved?.date === today() ? saved : { date: today(), lists: {} };
}
const recordKey = () => `${mode}-${settings.seconds}`;
function addRecord(r) {
  const records = loadRecords(), row = { name: r.name, score: r.score, time: Date.now() };
  r.time = row.time;
  const list = [...(records.lists[recordKey()] ?? []), row].sort((a, b) => b.score - a.score).slice(0, 3);
  records.lists[recordKey()] = list;
  save("brainRocket2.records", records);
  return list.includes(row);
}
function showRecords(newOne = null) {
  const list = loadRecords().lists[recordKey()] ?? [];
  $("recordTitle").textContent = `${mode === "real" ? "실제 뇌파" : "연습"}, ${settings.seconds}초 비행`;
  for (const box of [$("recordList"), $("resultRecords")]) {
    box.replaceChildren();
    if (!list.length) { const li = document.createElement("li"); li.textContent = "아직 기록이 없어요."; box.append(li); }
    list.forEach((r, i) => {
      const li = document.createElement("li");
      if (newOne && r.time === newOne.time) li.className = "new";
      for (const [cls, text] of [["", i + 1], ["who", r.name], ["", r.score.toLocaleString() + "점"]]) {
        const cell = document.createElement("span");
        cell.className = cls;
        cell.textContent = text;            // textContent라서 이름에 특수문자가 있어도 안전하다
        li.append(cell);
      }
      box.append(li);
    });
  }
}

@@DRAW@@

/* ═══ 9. 글자와 계기판 ═══ */
function put(id, text) { const el = $(id); if (el.textContent !== String(text)) el.textContent = text; }
function showNumbers() {
  const signal = getSignal();
  put("timeText", Math.ceil(ticksLeft / 10));
  put("leftText", Math.ceil(goalKm - km).toLocaleString());
  put("candyText", candy);
  put("attText", signal.ready ? Math.round(attention) : "–");
  put("medText", signal.ready ? Math.round(meditation) : "–");
  $("attFill").style.transform = `scaleY(${signal.ready ? attention / 100 : 0})`;
  $("medFill").style.transform = `scaleY(${signal.ready ? meditation / 100 : 0})`;
  $("mapRocket").style.bottom = km / goalKm * 100 + "%";
  document.querySelectorAll("#mapList li").forEach((li, i) => li.classList.toggle("done", i <= place));
  put("realHelp", signal.state === "good" && signal.ready ? signal.text : `${signal.text}. ${signal.help ?? ""}`);

  // 가운데 안내 카드
  const lost = state === "running" && waiting >= 12;
  $("intro").hidden = !(state === "ready" || state === "paused" || lost);
  if (state === "paused") { put("introTitle", "잠깐 멈췄어요"); put("introText", "‘계속하기’를 누르면 이어서 날아가요."); }
  else if (lost) { put("introTitle", "신호를 기다리고 있어요"); put("introText", signal.help ?? "시간도 함께 멈췄어요."); }
  else if (state === "ready") {
    put("introTitle", "별콩이를 집에 데려다주세요");
    put("introText", !signal.ready ? signal.help ?? "" : attention >= settings.target ? "좋아요! 곧 카운트다운을 시작해요."
      : mode === "test" ? `키보드 ↑ 를 눌러 집중을 ${settings.target} 이상으로 올리면 출발해요. 낮아지면 추락!` : `집중이 ${settings.target} 이상이 되면 출발해요. 낮아지면 추락!`);
  }
  $("alarm").hidden = !falling || lost || state === "paused";
  put("alarmText", `집중을 ${settings.target} 이상으로 올리면 다시 날아요`);
  $("mission").hidden = !mission || falling || state === "paused";
  if (mission) {
    $("mission").classList.toggle("relax", mission.kind === "relax");
    put("missionTitle", mission.step === "won" ? "성공! 별사탕 10개" : mission.step === "lost" ? "괜찮아, 계속 가자!" : mission.title);
    put("missionText", mission.kind === "focus" ? `집중을 ${mission.goal} 이상으로!` : `이완을 ${mission.goal} 이상으로, 편안하게. 지금은 추락하지 않아요`);
    $("missionBar").style.transform = `scaleX(${mission.step === "won" ? 1 : mission.score / MISSION_NEED})`;
  }
  $("soundHint").hidden = !settings.sound || ac?.state === "running";
}

/* ═══ 10. 버튼, 설정, 키보드 ═══ */
function updateButtons() {
  $("pauseBtn").disabled = state !== "running" && state !== "paused";
  $("pauseBtn").textContent = state === "paused" ? "계속하기" : "잠깐 멈춤";
  $("pauseBtn").hidden = $("pauseBtn").disabled;
}
function showSettings() {
  $("targetInput").value = $("targetOut").value = settings.target;
  $("powerInput").value = settings.power;
  $("powerOut").value = Number(settings.power).toFixed(1);
  $("musicCheck").checked = settings.music;
  document.querySelectorAll('[name="seconds"]').forEach(r => { r.checked = Number(r.value) === settings.seconds; });
  $("goalLine").style.bottom = `calc((100% - 3px) * ${settings.target / 100})`;
  $("soundBtn").textContent = settings.sound ? "소리 끄기" : "소리 켜기";
  $("soundBtn").setAttribute("aria-pressed", settings.sound);
}
function change(key, value) { settings[key] = value; saveSettings(); showSettings(); }
function setMode(next) {
  if (next === mode) return;
  mode = next;
  clearSamples();
  $("testModeBtn").setAttribute("aria-pressed", mode === "test");
  $("realModeBtn").setAttribute("aria-pressed", mode === "real");
  $("testPanel").hidden = mode !== "test";
  $("realPanel").hidden = mode !== "real";
  if (mode === "real") connect(); else disconnect();
  resetGame();
}
function togglePanel(open = $("panel").hidden) {
  $("panel").hidden = !open;
  $("panelBtn").setAttribute("aria-expanded", open);
  pauseWhile(open);
}

$("pauseBtn").onclick = e => { togglePause(); e.target.blur(); };
$("panelBtn").onclick = () => togglePanel();
$("soundBtn").onclick = () => {
  change("sound", !settings.sound);
  if (ac) master.gain.value = settings.sound ? 1 : 0;
};
$("resetBtn").onclick = () => { togglePanel(false); resetGame(); };
$("closeBtn").onclick = () => $("resultDialog").close();
$("resultDialog").onclose = () => { clearTimeout(nextTimer); if (state === "finished") resetGame(); };
$("portBtn").hidden = !DIRECT || !navigator.serial;
$("portBtn").onclick = choosePort;
$("testModeBtn").onclick = () => { save("brainRocket.mode", "test"); setMode("test"); };
$("realModeBtn").onclick = () => { save("brainRocket.mode", "real"); setMode("real"); };
$("targetInput").oninput = e => change("target", Number(e.target.value));
$("targetInput").onpointerup = e => e.target.blur();   // 방향키가 다시 집중을 움직이도록
$("powerInput").oninput = e => change("power", Number(e.target.value));
$("musicCheck").onchange = e => change("music", e.target.checked);
document.querySelectorAll('[name="seconds"]').forEach(r => {
  r.onchange = () => { change("seconds", Number(r.value)); showRecords(); if (state === "ready") resetGame(); };
});
$("nameInput").value = load("brainRocket2.name", "");
$("nameInput").oninput = e => save("brainRocket2.name", e.target.value);
$("clearBtn").onclick = () => {
  if (!confirm("오늘 기록을 모두 지울까요? 되돌릴 수 없어요.")) return;
  save("brainRocket2.records", { date: today(), lists: {} });
  showRecords();
};
for (const name of ["att", "med"]) $(name + "Slider").oninput = e => { $("autoCheck").checked = false; setSlider(name, Number(e.target.value)); };

const KEYS = { ArrowUp: ["att", 5], ArrowDown: ["att", -5], ArrowRight: ["med", 5], ArrowLeft: ["med", -5] };
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && !$("panel").hidden) { togglePanel(false); return; }
  if (!KEYS[e.key] || mode !== "test" || $("resultDialog").open || !$("panel").hidden || e.target === $("targetInput")) return;
  e.preventDefault();
  $("autoCheck").checked = false;
  const [name, amount] = KEYS[e.key];
  setSlider(name, Number($(name + "Slider").value) + amount);
});
document.addEventListener("pointerup", startAudio);
document.addEventListener("keyup", startAudio);
document.addEventListener("visibilitychange", () => pauseWhile(document.hidden));

PLACES.forEach(p => {
  const li = document.createElement("li");
  li.textContent = p.name;
  li.style.bottom = p.at * 100 + "%";
  $("mapList").append(li);
});
$("mapList").insertAdjacentHTML("beforeend", `<svg id="mapRocket" viewBox="0 0 46 60" aria-hidden="true"><path d="M7 20h32v34H7z" fill="#fff" stroke="#3a1d3d" stroke-width="3"/><path d="M7 20l5-12h22l5 12z" fill="#e8446d" stroke="#3a1d3d" stroke-width="3"/><path d="M7 40h32v14H7z" fill="#ff8fab" stroke="#3a1d3d" stroke-width="3"/></svg>`);

/* ═══ 11. 시작! ═══ */
if (!DIRECT) new EventSource("/alive");         // 실행 프로그램으로 연 경우, 화면이 열려 있는 동안 켜져 있게 한다
let lastFrame = performance.now(), saved = 0, frameTime = 16;
function frame(now) {
  const passed = clamp(now - lastFrame, 0, 300);
  lastFrame = now;
  saved += passed;
  while (saved >= TICK) { saved -= TICK; gameTick(); }
  frameTime += (passed - frameTime) * 0.02;
  if (frameTime > 45 && now > 5000) plain = true;              // 느린 컴퓨터에서는 그림자를 빼서 가볍게 한다
  playMusic();
  drawScene(state === "paused" ? 0 : passed / 1000);
  showNumbers();
  requestAnimationFrame(frame);
}
showSettings();
resetGame(true);
startAudio();                                   // 소리를 바로 허락하는 브라우저라면 누르지 않아도 나온다
requestAnimationFrame(frame);
document.fonts.load("40px Jua", "뇌파우유");
autoConnect();
