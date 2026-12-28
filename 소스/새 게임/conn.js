// 실제 뇌파 모드: 뇌파로켓.exe가 보내는 JSON을 웹소켓으로 받는다
let bridgeStatus = "";         // 뇌파로켓.exe가 알려 주는 연결 상황
let socket = null, retryTimer = 0, lastDataTime = -Infinity, poorSignal = 200, rawAttention = 0;

function receive(att, med, poor) {
  lastDataTime = performance.now();
  poorSignal = poor;
  rawAttention = att;
  // 집중도 0은 "아직 계산하지 못함"이라는 뜻이라 평균에 넣지 않는다
  if (poor < BAD_SIGNAL && att > 0) addSample(clamp(att, 0, 100), clamp(med, 0, 100));
  else clearSamples();
}

function connect() {
  if (DIRECT) { openPort(); return; }
  clearTimeout(retryTimer);
  const ws = new WebSocket(WS_URL);
  socket = ws;
  ws.onmessage = event => {
    if (ws !== socket) return;
    let data;
    try { data = JSON.parse(event.data); } catch { return; }      // 이상한 글자는 무시
    if (typeof data?.status === "string") { bridgeStatus = data.status; return; }
    const { attention: att, meditation: med, poor_signal: poor } = data ?? {};
    if (![att, med, poor].every(Number.isFinite)) return;         // 숫자가 아니면 무시
    receive(att, med, poor);
  };
  ws.onclose = () => {
    if (ws !== socket) return;                                    // 우리가 일부러 끊은 경우
    lastDataTime = -Infinity;
    clearSamples();
    retryTimer = setTimeout(connect, RETRY_MS);
  };
}
function disconnect() {
  if (DIRECT) { closePort(); return; }
  clearTimeout(retryTimer);
  const old = socket;
  socket = null;
  lastDataTime = -Infinity;
  if (old) old.close();
}

// 파일을 바로 연 경우: 크롬과 엣지의 Web Serial 기능으로 블루투스 COM 포트를 읽는다
let known = [];                 // 전에 허락받은 포트들. 클릭 없이 차례로 열어 본다
let port = null, reader = null, portRun = 0, portState = "none";   // none → opening → open / failed

async function choosePort() {
  let picked;
  try { picked = await navigator.serial.requestPort(); } catch { return; }   // 고르지 않고 창을 닫은 경우
  await closePort();
  known = [];                                   // 직접 고른 포트만 쓴다
  port = picked;
  if (mode === "real") openPort();
}
async function autoConnect() {
  if (!DIRECT || !navigator.serial || load("brainRocket.mode", "real") !== "real") return;
  try { known = await navigator.serial.getPorts(); } catch { return; }
  if (!known.length || port || state !== "ready") return;
  port = known[0];
  setMode("real");
}
async function openPort() {
  if (!port) return;
  const run = ++portRun;
  while (run === portRun) {                     // 끊기면 2초 뒤 다시 연다
    const mine = port;
    let gotData = false, searchTimer = 0;
    portState = "opening";
    try {
      await mine.open({ baudRate: 57600 });
      if (run === portRun) {
        portState = "open";
        reader = mine.readable.getReader();
        const parse = makeParser(() => { gotData = true; });
        if (known.length > 1) searchTimer = setTimeout(() => { if (!gotData) reader?.cancel().catch(() => {}); }, SEARCH_MS);
        for (;;) {
          const { value, done } = await reader.read();
          if (done || run !== portRun) break;
          parse(value);
        }
      }
    } catch { /* 아래에서 정리하고 다시 연다 */ }
    clearTimeout(searchTimer);
    try { reader?.releaseLock(); } catch { /* 이미 풀림 */ }
    reader = null;
    try { await mine.close(); } catch { /* 열리지 않았던 포트 */ }
    if (run !== portRun) return;
    portState = "failed";
    if (!gotData && known.length > 1) port = known[(known.indexOf(mine) + 1) % known.length];
    lastDataTime = -Infinity;
    clearSamples();
    await new Promise(next => setTimeout(next, RETRY_MS));
  }
}
async function closePort() {
  portRun++;
  portState = "none";
  lastDataTime = -Infinity;
  try { await reader?.cancel(); } catch { /* 이미 끊김 */ }
}

// ThinkGear 패킷 [AA][AA][길이][알맹이][체크섬]을 해석한다
function makeParser(onData) {
  let bytes = [];
  const latest = { att: 0, med: 0, poor: 200 };
  return chunk => {
    bytes.push(...chunk);
    while (bytes.length >= 4) {
      if (bytes[0] !== 0xAA || bytes[1] !== 0xAA || bytes[2] > 169) { bytes.shift(); continue; }
      const length = bytes[2];
      if (bytes.length < length + 4) return;
      const body = bytes.slice(3, 3 + length);
      const sum = body.reduce((a, b) => a + b, 0);
      if ((~sum & 255) !== bytes[3 + length]) { bytes.shift(); continue; }
      bytes = bytes.slice(length + 4);
      if (readPacket(body, latest)) { onData(); receive(latest.att, latest.med, latest.poor); }
    }
  };
}
function readPacket(b, latest) {
  let found = false;
  for (let i = 0; i < b.length;) {
    let extended = false;
    while (b[i] === 0x55) { extended = true; i++; }
    if (i + 1 >= b.length) break;
    const code = b[i], value = b[i + 1];
    i += 2;
    if (code >= 0x80) { i += value; continue; }  // 여러 바이트짜리 값(원시 뇌파 등)은 건너뛴다
    const key = { 2: "poor", 4: "att", 5: "med" }[code];
    if (extended || !key) continue;
    latest[key] = Math.min(value, key === "poor" ? 200 : 100);
    found = true;
  }
  return found;
}
function directHelp() {
  if (!navigator.serial) return "이 브라우저는 헤드밴드에 연결할 수 없어요. 크롬이나 엣지로 이 파일을 열어 주세요.";
  if (!port) return "헤드밴드를 켜고 윈도우 블루투스에 연결한 뒤, 위 버튼을 눌러 헤드밴드(COM 포트)를 골라 주세요.";
  if (portState === "failed") return "포트를 열지 못했어요. 헤드밴드 전원을 확인해 주세요. 계속 다시 시도해요. 안 되면 다른 포트를 골라 보세요.";
  if (portState === "opening") return "헤드밴드에 연결하고 있어요. 10초 넘게 걸릴 수 있어요.";
  return "값을 기다리고 있어요. 10초가 지나도 그대로면 다른 COM 포트를 골라 보세요.";
}

// 지금 신호 상태: state는 상태등 색, ready는 게임을 진행해도 되는지
function getSignal() {
  if (mode === "test") return { state: "good", ready: true, text: "신호 양호 (테스트)" };
  if (DIRECT && performance.now() - lastDataTime > STALE_MS)
    return { state: "wait", ready: false, text: "연결 대기", help: directHelp() };
  if (!DIRECT && (!socket || socket.readyState !== WebSocket.OPEN))
    return { state: "wait", ready: false, text: "연결 대기", help: "바탕화면 폴더의 뇌파로켓.exe를 다시 더블클릭해 주세요." };
  if (performance.now() - lastDataTime > STALE_MS)
    return { state: "wait", ready: false, text: "연결 대기", help: bridgeStatus || "헤드밴드를 찾고 있어요. 전원과 블루투스 연결을 확인해 주세요." };
  if (poorSignal >= BAD_SIGNAL)
    return { state: "bad", ready: false, text: "이마 밀착 필요", help: "센서를 이마에 꼭 붙이고, 귀 집게도 확인해 주세요. 머리카락이 끼면 안 돼요." };
  if (rawAttention <= 0)
    return { state: "good", ready: false, text: "신호 양호 · 집중도 계산 중", help: "신호는 좋아요. 몇 초만 가만히 기다려 주세요." };
  return { state: "good", ready: true, text: "신호 양호", help: "준비 끝! 발사할 수 있어요." };
}

