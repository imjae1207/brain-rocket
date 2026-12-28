package main

import "testing"

func TestFeed(t *testing.T) {
	payload := []byte{0x02, 0, 0x83, 3, 1, 2, 3, 0x04, 71, 0x05, 48}
	var sum byte
	for _, b := range payload {
		sum += b
	}
	good := append(append([]byte{0xAA, 0xAA, byte(len(payload))}, payload...), ^sum)
	bad := append([]byte{}, good...)
	bad[len(bad)-1]++
	stream := append(append([]byte{9, 0xAA}, bad...), good...)
	var p parser
	var v values
	count := 0
	for _, b := range stream {
		if p.feed([]byte{b}, &v) {
			count++
		}
	}
	if count != 1 || v != (values{71, 48, 0}) {
		t.Fatal(count, v)
	}
}

func TestTGC(t *testing.T) {
	v, ok := parseTGC([]byte(`{"eSense":{"attention":60,"meditation":40},"eegPower":{"delta":1},"poorSignalLevel":0}`))
	if !ok || v != (values{60, 40, 0}) {
		t.Fatal(v, ok)
	}
	if _, ok := parseTGC([]byte(`{"poorSignalLevel":200,"status":"scanning"}`)); ok {
		t.Fatal("scanning")
	}
}
