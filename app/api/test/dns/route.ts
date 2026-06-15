import { NextResponse } from 'next/server';
import dns from 'dns';

function resolveWithTimer(domain: string, server?: string): Promise<number> {
  return new Promise((resolve) => {
    const resolver = new dns.promises.Resolver();
    if (server) {
      resolver.setServers([server]);
    }
    const start = Date.now();
    resolver.resolve4(domain).then(() => {
      resolve(Date.now() - start);
    }).catch(() => {
      resolve(-1);
    });
  });
}

export async function GET() {
  const domain = 'www.google.com';
  
  const isp_dns_ms = await resolveWithTimer(domain);
  const cloudflare_dns_ms = await resolveWithTimer(domain, '1.1.1.1');
  const google_dns_ms = await resolveWithTimer(domain, '8.8.8.8');
  
  return NextResponse.json({
    domain,
    isp_dns_ms,
    cloudflare_dns_ms,
    google_dns_ms
  });
}
