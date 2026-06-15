import { NextResponse } from 'next/server';
import ping from 'ping';

function parseProbeTime(time: number | string): number | null {
  const parsed = typeof time === 'number' ? time : Number(time);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const target = searchParams.get('target') || '8.8.8.8';
  const count = parseInt(searchParams.get('count') || '10', 10);
  
  const rtts: number[] = [];
  let lost = 0;
  
  for (let i = 0; i < count; i++) {
    const res = await ping.promise.probe(target, { timeout: 2 });
    const rtt = parseProbeTime(res.time);
    if (res.alive && rtt !== null) {
      rtts.push(rtt);
    } else {
      lost++;
    }
  }
  
  return NextResponse.json({
    target,
    sent: count,
    lost,
    loss_pct: (lost / count) * 100,
    rtts_ms: rtts,
    avg_rtt: rtts.length ? rtts.reduce((a, b) => a + b, 0) / rtts.length : null
  });
}
