import { NextResponse } from 'next/server';
import { exec } from 'child_process';
import os from 'os';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const targetParam = searchParams.get('target') || '8.8.8.8';
  
  // Sanitize target to prevent command injection (allow only alphanumeric, dots, and hyphens)
  const target = targetParam.replace(/[^a-zA-Z0-9.-]/g, '');
  
  const isWindows = os.platform() === 'win32';
  const command = isWindows ? `tracert -d -h 15 ${target}` : `traceroute -m 15 -n ${target}`;

  try {
    const promise = new Promise((resolve) => {
      exec(command, (error, stdout, stderr) => {
        resolve({ error, stdout, stderr });
      });
    });

    const result: any = await promise;

    // Handle missing command gracefully without crashing
    if (result.error && (result.error.code === 'ENOENT' || result.error.code === 127)) {
      return NextResponse.json({ 
        target, 
        hops: [{ hop: 1, ip: `Error: ${isWindows ? 'tracert' : 'traceroute'} command not found on this system. Please install it to use this feature.`, rtt1: 'N/A' }] 
      });
    }

    const lines = (result.stdout || '').split('\n');
    const hops: any[] = [];

    if (isWindows) {
      for (const line of lines) {
        const match = line.match(/^\s*(\d+)\s+(?:[<*0-9]+\s+ms|\*)\s+(?:[<*0-9]+\s+ms|\*)\s+(?:[<*0-9]+\s+ms|\*)\s+([a-zA-Z0-9.:-]+)/);
        if (match) {
          const rttMatch = line.match(/(?:<)?(\d+)\s+ms/);
          hops.push({
            hop: parseInt(match[1], 10),
            ip: match[2],
            rtt1: rttMatch ? rttMatch[1] : '*'
          });
        } else if (line.match(/^\s*(\d+)\s+\*/)) {
          const hopMatch = line.match(/^\s*(\d+)/);
          if (hopMatch) {
             hops.push({
               hop: parseInt(hopMatch[1], 10),
               ip: 'Request timed out.',
               rtt1: '*'
             });
          }
        }
      }
    } else {
      for (const line of lines) {
        const match = line.match(/^\s*(\d+)\s+([a-zA-Z0-9.:-]+)\s+([0-9.]+)\s+ms/);
        if (match) {
          hops.push({
            hop: parseInt(match[1], 10),
            ip: match[2],
            rtt1: match[3]
          });
        } else if (line.match(/^\s*(\d+)\s+\*/)) {
          const hopMatch = line.match(/^\s*(\d+)/);
          if (hopMatch) {
             hops.push({
               hop: parseInt(hopMatch[1], 10),
               ip: 'Request timed out.',
               rtt1: '*'
             });
          }
        }
      }
    }

    if (hops.length === 0) {
      hops.push({ hop: 1, ip: 'No hops parsed or command failed', rtt1: 'N/A' });
    }

    return NextResponse.json({ target, hops });
  } catch (e) {
    return NextResponse.json({ error: String(e), target, hops: [{ hop: 1, ip: 'Error executing traceroute', rtt1: 'N/A' }] }, { status: 200 });
  }
}
