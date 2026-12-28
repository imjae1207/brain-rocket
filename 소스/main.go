// 뇌파 로켓 실행 프로그램
// 게임 화면을 브라우저로 열고, 헤드밴드 값을 웹소켓으로 화면에 보낸다.
package main

import (
	_ "embed"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

//go:embed index.html
var page []byte

const (
	firstPort  = 8765 // 최고 기록이 주소별로 저장되므로 되도록 같은 번호를 쓴다
	appName    = "brain-rocket"
	idleExit   = 60 * time.Second // 화면이 모두 닫히고 이만큼 지나면 끝낸다
	silentTime = 6 * time.Second  // 이만큼 값이 없으면 다른 연결을 찾는다
)

type values struct {
	Attention  int `json:"attention"`
	Meditation int `json:"meditation"`
	PoorSignal int `json:"poor_signal"`
}

// hub는 접속한 화면들을 기억하고 값을 보낸다.
type hub struct {
	mu       sync.Mutex
	sockets  map[*websocket.Conn]bool
	status   string
	pages    int
	lastSeen time.Time
}

func (h *hub) send(v any) {
	data, _ := json.Marshal(v)
	h.mu.Lock()
	defer h.mu.Unlock()
	for c := range h.sockets {
		c.SetWriteDeadline(time.Now().Add(2 * time.Second))
		if c.WriteMessage(websocket.TextMessage, data) != nil {
			c.Close()
			delete(h.sockets, c)
		}
	}
}

func (h *hub) setStatus(s string) {
	h.mu.Lock()
	h.status = s
	h.mu.Unlock()
	h.send(map[string]string{"status": s})
}

// wanted: "실제 뇌파" 모드인 화면이 있을 때만 헤드밴드에 연결한다.
func (h *hub) wanted() bool {
	h.mu.Lock()
	defer h.mu.Unlock()
	return len(h.sockets) > 0
}

func (h *hub) handleSocket(w http.ResponseWriter, r *http.Request) {
	up := websocket.Upgrader{} // 기본값: 같은 주소에서 열린 화면만 허용
	c, err := up.Upgrade(w, r, nil)
	if err != nil {
		return
	}
	h.mu.Lock()
	if h.status != "" {
		c.WriteJSON(map[string]string{"status": h.status})
	}
	h.sockets[c] = true
	h.mu.Unlock()
	for {
		if _, _, err := c.ReadMessage(); err != nil {
			break
		}
	}
	h.mu.Lock()
	delete(h.sockets, c)
	h.mu.Unlock()
	c.Close()
}

func (h *hub) handleAlive(w http.ResponseWriter, r *http.Request) {
	h.mu.Lock()
	h.pages++
	h.mu.Unlock()
	defer func() {
		h.mu.Lock()
		h.pages--
		h.lastSeen = time.Now()
		h.mu.Unlock()
	}()
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-store")
	tick := time.NewTicker(10 * time.Second)
	defer tick.Stop()
	for {
		if _, err := io.WriteString(w, ": ok\n\n"); err != nil {
			return
		}
		w.(http.Flusher).Flush()
		select {
		case <-r.Context().Done():
			return
		case <-tick.C:
		}
	}
}

func (h *hub) exitWhenIdle() {
	for range time.Tick(2 * time.Second) {
		h.mu.Lock()
		idle := h.pages == 0 && time.Since(h.lastSeen) > idleExit
		h.mu.Unlock()
		if idle {
			os.Exit(0)
		}
	}
}

func alreadyRunning(url string) bool {
	client := http.Client{Timeout: time.Second}
	res, err := client.Get(url + "/who")
	if err != nil {
		return false
	}
	defer res.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(res.Body, 64))
	return string(body) == appName
}

func main() {
	fixedPort := flag.String("port", "", "헤드밴드 포트를 직접 지정 (예: COM5)")
	noBrowser := flag.Bool("no-browser", false, "브라우저를 열지 않음")
	flag.Parse()
	show := func(url string) {
		if *noBrowser {
			return
		}
		if err := openBrowser(url); err != nil {
			showError("브라우저를 열지 못했어요. 주소창에 직접 입력해 주세요:\n" + url)
		}
	}

	var listener net.Listener
	var url string
	for port := firstPort; port < firstPort+10; port++ {
		url = fmt.Sprintf("http://127.0.0.1:%d", port)
		var err error
		if listener, err = net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", port)); err == nil {
			break
		}
		if alreadyRunning(url) { // 두 번 더블클릭한 경우: 화면만 다시 연다
			show(url)
			return
		}
	}
	if listener == nil {
		showError("프로그램을 시작하지 못했어요. 컴퓨터를 다시 켠 뒤 실행해 주세요.")
		os.Exit(1)
	}

	h := &hub{sockets: map[*websocket.Conn]bool{}, lastSeen: time.Now()}
	mux := http.NewServeMux()
	mux.HandleFunc("/{$}", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		w.Write(page)
	})
	mux.HandleFunc("/who", func(w http.ResponseWriter, r *http.Request) { io.WriteString(w, appName) })
	mux.HandleFunc("/ws", h.handleSocket)
	mux.HandleFunc("/alive", h.handleAlive)

	go h.exitWhenIdle()
	go findHeadband(h, *fixedPort)
	go show(url)
	if err := http.Serve(listener, mux); err != nil {
		showError("프로그램이 멈췄어요: " + err.Error())
	}
}
