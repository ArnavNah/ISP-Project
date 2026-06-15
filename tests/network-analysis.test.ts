import { describe, expect, it } from "vitest";

import { analyzeDiagnosticResults } from "../lib/network-analysis";

describe("analyzeDiagnosticResults", () => {
  it("flags severe instability when packet loss and congestion stack up", () => {
    const analysis = analyzeDiagnosticResults({
      speed: { download_mbps: 38, duration: 5.4 },
      ping: {
        target: "8.8.8.8",
        sent: 20,
        lost: 1,
        loss_pct: 3,
        avg_rtt: 95,
        rtts_ms: [42, 48, 90, 110, 95],
      },
      dns: {
        domain: "www.google.com",
        isp_dns_ms: 120,
        cloudflare_dns_ms: 35,
        google_dns_ms: 40,
      },
      bufferbloat: {
        avg_idle: 18,
        avg_loaded: 103,
        bufferbloat_ms: 85,
      },
      traceroute: {
        target: "8.8.8.8",
        hops: [
          { hop: 1, ip: "192.168.0.1", rtt1: "5" },
          { hop: 2, ip: "10.0.0.1", rtt1: "10" },
          { hop: 3, ip: "172.16.0.1", rtt1: "55" },
          { hop: 4, ip: "8.8.8.8", rtt1: "120" },
        ],
      },
    });

    expect(analysis.hasEnoughData).toBe(true);
    expect(analysis.score).toBeLessThan(30);
    expect(analysis.grade).toBe("Critical");
    expect(analysis.primaryDiagnosis).toContain("Packet loss");
    expect(analysis.metrics.routeSpikeCount).toBe(2);
    expect(analysis.recommendations[0]).toContain("packet loss");
  });

  it("keeps a healthy network in the excellent band", () => {
    const analysis = analyzeDiagnosticResults({
      speed: { download_mbps: 220, duration: 2.2 },
      ping: {
        target: "8.8.8.8",
        sent: 20,
        lost: 0,
        loss_pct: 0,
        avg_rtt: 18,
        rtts_ms: [18, 19, 20, 19, 18, 18],
      },
      dns: {
        domain: "www.google.com",
        isp_dns_ms: 20,
        cloudflare_dns_ms: 23,
        google_dns_ms: 25,
      },
      bufferbloat: {
        avg_idle: 14,
        avg_loaded: 20,
        bufferbloat_ms: 6,
      },
      traceroute: {
        target: "8.8.8.8",
        hops: [
          { hop: 1, ip: "192.168.0.1", rtt1: "3" },
          { hop: 2, ip: "10.0.0.1", rtt1: "6" },
          { hop: 3, ip: "172.16.0.1", rtt1: "11" },
          { hop: 4, ip: "8.8.8.8", rtt1: "18" },
        ],
      },
    });

    expect(analysis.score).toBeGreaterThanOrEqual(85);
    expect(analysis.grade).toBe("Excellent");
    expect(analysis.primaryDiagnosis).toContain("Throughput is mostly healthy");
    expect(analysis.metrics.jitterMs).toBe(0.8);
    expect(analysis.metrics.routeSpikeCount).toBe(0);
  });

  it("isolates DNS as the dominant bottleneck when the rest of the path is healthy", () => {
    const analysis = analyzeDiagnosticResults({
      speed: { download_mbps: 300, duration: 1.8 },
      ping: {
        target: "8.8.8.8",
        sent: 20,
        lost: 0,
        loss_pct: 0,
        avg_rtt: 20,
        rtts_ms: [20, 21, 20, 19, 20, 21],
      },
      dns: {
        domain: "www.google.com",
        isp_dns_ms: 110,
        cloudflare_dns_ms: 18,
        google_dns_ms: 20,
      },
      bufferbloat: {
        avg_idle: 16,
        avg_loaded: 24,
        bufferbloat_ms: 8,
      },
      traceroute: {
        target: "8.8.8.8",
        hops: [
          { hop: 1, ip: "192.168.0.1", rtt1: "2" },
          { hop: 2, ip: "10.0.0.1", rtt1: "5" },
          { hop: 3, ip: "172.16.0.1", rtt1: "11" },
          { hop: 4, ip: "8.8.8.8", rtt1: "21" },
        ],
      },
    });

    expect(analysis.grade).toBe("Excellent");
    expect(analysis.primaryDiagnosis).toContain("DNS lookups");
    expect(analysis.metrics.dnsPenaltyMs).toBe(92);
    expect(analysis.recommendations).toContain(
      "Switch one device to Cloudflare or Google DNS to confirm whether slow browsing is DNS-related.",
    );
  });
});
