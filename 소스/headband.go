package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net"
	"sort"
	"strings"
	"time"

	"go.bug.st/serial"
	"go.bug.st/serial/enumerator"
)

const (
	tgcAddress = "127.0.0.1:13854" // ThinkGear Connector(TGC)
	baud       = 57600
)

// findHeadband는 TGC, 블루투스 포트 순서로 헤드밴드를 계속 찾는다.
func findHeadband(h *hub, fixedPort string) {
	for {
		if !h.wanted() {
			time.Sleep(300 * time.Millisecond)
			continue
		}
		readTGC(h)

		ports := []string{fixedPort}
		if fixedPort == "" {
			ports = bluetoothPorts()
		}
		if len(ports) == 0 {
			h.setStatus("헤드밴드를 찾지 못했어요. 전원을 켜고 윈도우 블루투스 설정에서 연결해 주세요. 계속 찾고 있어요.")
		}
		for _, name := range ports {
			if !h.wanted() {
				break
			}
			h.setStatus(name + " 포트에서 헤드밴드를 찾고 있어요. 10초 넘게 걸릴 수 있어요.")
			readSerial(h, name)
		}
		time.Sleep(2 * time.Second)
	}
}

// bluetoothPorts는 USB 포트를 뺀다. 아두이노 같은 USB 장치는 포트를 열기만 해도
// 다시 시작되므로 건드리지 않는다.
func bluetoothPorts() []string {
	list, err := enumerator.GetDetailedPortsList()
	if err != nil {
		return nil
	}
	var names []string
	for _, p := range list {
		if !p.IsUSB {
			names = append(names, p.Name)
		}
	}
	sort.Strings(names)
	return names
}

// readTGC는 TGC가 켜져 있으면 값을 받아 보낸다. 값이 끊기면 돌아온다.
func readTGC(h *hub) {
	conn, err := net.DialTimeout("tcp", tgcAddress, time.Second)
	if err != nil {
		return
	}
	defer conn.Close()
	h.setStatus("ThinkGear Connector와 연결됐어요. 헤드밴드 값을 기다리고 있어요.")
	io.WriteString(conn, `{"enableRawOutput": false, "format": "Json"}`)

	var buffer []byte
	chunk := make([]byte, 4096)
	lastValue := time.Now()
	for h.wanted() && time.Since(lastValue) < 2*silentTime {
		conn.SetReadDeadline(time.Now().Add(time.Second))
		n, err := conn.Read(chunk)
		buffer = append(buffer, chunk[:n]...)
		for {
			end := bytes.IndexByte(buffer, '\r')
			if end < 0 {
				break
			}
			if v, ok := parseTGC(buffer[:end]); ok {
				lastValue = time.Now()
				h.send(v)
			}
			buffer = buffer[end+1:]
		}
		if len(buffer) > 1<<16 {
			buffer = nil
		}
		if err != nil {
			if e, ok := err.(net.Error); !ok || !e.Timeout() {
				return
			}
		}
	}
}

func parseTGC(line []byte) (values, bool) {
	var m struct {
		Status string `json:"status"`
		Poor   *int   `json:"poorSignalLevel"`
		ESense struct {
			Attention  int `json:"attention"`
			Meditation int `json:"meditation"`
		} `json:"eSense"`
	}
	// status가 있으면 아직 헤드밴드를 찾는 중(scanning)이라는 뜻이다
	if json.Unmarshal(line, &m) != nil || m.Poor == nil || strings.Contains(m.Status, "scanning") {
		return values{}, false
	}
	return values{m.ESense.Attention, m.ESense.Meditation, *m.Poor}, true
}

// readSerial은 포트를 열고 ThinkGear 값을 읽는다. 값이 없거나 끊기면 돌아온다.
func readSerial(h *hub, name string) {
	port, err := serial.Open(name, &serial.Mode{BaudRate: baud})
	if err != nil {
		return
	}
	defer port.Close()
	port.SetReadTimeout(time.Second)

	var p parser
	latest := values{PoorSignal: 200}
	chunk := make([]byte, 1024)
	lastValue := time.Now()
	for h.wanted() && time.Since(lastValue) < silentTime {
		n, err := port.Read(chunk)
		if err != nil {
			return
		}
		if p.feed(chunk[:n], &latest) {
			lastValue = time.Now()
			h.send(latest)
		}
	}
}

// parser는 ThinkGear 패킷 [AA][AA][길이][알맹이][체크섬]을 해석한다.
type parser struct{ buffer []byte }

// feed는 바이트를 넣고, 새 값이 있으면 v를 고친 뒤 true를 돌려준다.
func (p *parser) feed(data []byte, v *values) bool {
	p.buffer = append(p.buffer, data...)
	found := false
	for {
		start := bytes.Index(p.buffer, []byte{0xAA, 0xAA})
		if start < 0 {
			if n := len(p.buffer); n > 0 && p.buffer[n-1] == 0xAA {
				p.buffer = []byte{0xAA} // 짝이 다음에 올 수 있다
			} else {
				p.buffer = nil
			}
			return found
		}
		p.buffer = p.buffer[start:]
		if len(p.buffer) < 3 {
			return found
		}
		length := int(p.buffer[2])
		if length > 169 {
			p.buffer = p.buffer[1:]
			continue
		}
		if len(p.buffer) < length+4 {
			return found
		}
		payload := p.buffer[3 : 3+length]
		var sum byte
		for _, b := range payload {
			sum += b
		}
		if ^sum != p.buffer[3+length] {
			p.buffer = p.buffer[1:]
			continue
		}
		if parsePayload(payload, v) {
			found = true
		}
		p.buffer = p.buffer[length+4:]
	}
}

func parsePayload(b []byte, v *values) bool {
	found := false
	for i := 0; i < len(b); {
		extended := false
		for i < len(b) && b[i] == 0x55 {
			extended = true
			i++
		}
		if i+1 >= len(b) {
			break
		}
		code, value := b[i], int(b[i+1])
		i += 2
		if code >= 0x80 { // 여러 바이트짜리 값(원시 뇌파 등)은 건너뛴다
			i += value
			continue
		}
		if extended {
			continue
		}
		switch code {
		case 0x02:
			v.PoorSignal = min(value, 200)
		case 0x04:
			v.Attention = min(value, 100)
		case 0x05:
			v.Meditation = min(value, 100)
		default:
			continue
		}
		found = true
	}
	return found
}
