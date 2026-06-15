import { NextResponse } from 'next/server';

export async function GET() {
  const start = Date.now();
  // Download 25MB from Cloudflare
  try {
    const res = await fetch('https://speed.cloudflare.com/__down?bytes=25000000', { cache: 'no-store' });
    const buffer = await res.arrayBuffer();
    const end = Date.now();
    const durationSec = (end - start) / 1000;
    const mbps = (buffer.byteLength * 8 / 1000000) / durationSec;
    
    return NextResponse.json({ download_mbps: mbps, duration: durationSec });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
