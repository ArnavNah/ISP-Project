import { NextResponse } from 'next/server';
import ping from 'ping';

function parseProbeTime(time: number | string): number | null {
  const parsed = typeof time === 'number' ? time : Number(time);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function GET() {
  const target = '8.8.8.8';
  const idle_rtts: number[] = [];
  const loaded_rtts: number[] = [];
  
  // Measure idle ping (5 pings)
  for (let i = 0; i < 5; i++) {
    const res = await ping.promise.probe(target, { timeout: 2 });
    const rtt = parseProbeTime(res.time);
    if (res.alive && rtt !== null) idle_rtts.push(rtt);
  }
  
  // Start download and measure loaded ping
  const controller = new AbortController();
  const downloadPromise = fetch('https://speed.cloudflare.com/__down?bytes=25000000', { signal: controller.signal, cache: 'no-store' }).catch(() => {});
  
  for (let i = 0; i < 10; i++) {
    const res = await ping.promise.probe(target, { timeout: 2 });
    const rtt = parseProbeTime(res.time);
    if (res.alive && rtt !== null) loaded_rtts.push(rtt);
  }
  
  controller.abort(); // Stop download
  
  const avg_idle = idle_rtts.length ? idle_rtts.reduce((a, b) => a + b, 0) / idle_rtts.length : 0;
  const avg_loaded = loaded_rtts.length ? loaded_rtts.reduce((a, b) => a + b, 0) / loaded_rtts.length : 0;
  
  return NextResponse.json({
    idle_rtts,
    loaded_rtts,
    avg_idle,
    avg_loaded,
    bufferbloat_ms: avg_loaded - avg_idle
  });
}
