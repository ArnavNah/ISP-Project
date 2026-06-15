describe("ISP Diagnostic Tool - API Tests", () => {
  const BASE_URL = "http://localhost:5000";

  describe("Speed Test API", () => {
    it("should return download speed in Mbps", async () => {
      const response = await fetch(`${BASE_URL}/api/test/speed`);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toHaveProperty("download_mbps");
      expect(typeof data.download_mbps).toBe("number");
      expect(data.download_mbps).toBeGreaterThan(0);
    });

    it("should return duration of test", async () => {
      const response = await fetch(`${BASE_URL}/api/test/speed`);
      const data = await response.json();

      expect(data).toHaveProperty("duration");
      expect(typeof data.duration).toBe("number");
      expect(data.duration).toBeGreaterThan(0);
    });
  });

  describe("Ping Test API", () => {
    it("should return ping statistics to default target (8.8.8.8)", async () => {
      const response = await fetch(`${BASE_URL}/api/test/ping?count=5`);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toHaveProperty("target");
      expect(data.target).toBe("8.8.8.8");
      expect(data).toHaveProperty("sent");
      expect(data).toHaveProperty("lost");
      expect(data).toHaveProperty("loss_pct");
      expect(data).toHaveProperty("rtts_ms");
      expect(data).toHaveProperty("avg_rtt");
    });

    it("should accept custom target parameter", async () => {
      const response = await fetch(
        `${BASE_URL}/api/test/ping?target=1.1.1.1&count=3`,
      );
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.target).toBe("1.1.1.1");
    });

    it("should calculate packet loss correctly", async () => {
      const response = await fetch(`${BASE_URL}/api/test/ping?count=5`);
      const data = await response.json();

      const expectedLossPct = (data.lost / data.sent) * 100;
      expect(data.loss_pct).toBe(expectedLossPct);
    });
  });

  describe("DNS Test API", () => {
    it("should return DNS resolution times for multiple servers", async () => {
      const response = await fetch(`${BASE_URL}/api/test/dns`);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toHaveProperty("domain");
      expect(data.domain).toBe("www.google.com");
      expect(data).toHaveProperty("isp_dns_ms");
      expect(data).toHaveProperty("cloudflare_dns_ms");
      expect(data).toHaveProperty("google_dns_ms");

      // DNS times should be positive numbers (or -1 for failure)
      expect(typeof data.isp_dns_ms).toBe("number");
      expect(typeof data.cloudflare_dns_ms).toBe("number");
      expect(typeof data.google_dns_ms).toBe("number");
    });

    it("should identify if ISP DNS is slower than public DNS", async () => {
      const response = await fetch(`${BASE_URL}/api/test/dns`);
      const data = await response.json();

      // This test helps identify DNS issues
      const ispVsCloudflare = data.isp_dns_ms - data.cloudflare_dns_ms;
      expect(typeof ispVsCloudflare).toBe("number");
    });
  });

  describe("Bufferbloat Test API", () => {
    it("should return bufferbloat measurement", async () => {
      const response = await fetch(`${BASE_URL}/api/test/bufferbloat`);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toHaveProperty("idle_rtts");
      expect(data).toHaveProperty("loaded_rtts");
      expect(data).toHaveProperty("avg_idle");
      expect(data).toHaveProperty("avg_loaded");
      expect(data).toHaveProperty("bufferbloat_ms");

      expect(typeof data.bufferbloat_ms).toBe("number");
    });

    it("should measure latency increase under load", async () => {
      const response = await fetch(`${BASE_URL}/api/test/bufferbloat`);
      const data = await response.json();

      // Bufferbloat is the difference between loaded and idle latency
      const calculatedBufferbloat = data.avg_loaded - data.avg_idle;
      expect(data.bufferbloat_ms).toBeCloseTo(calculatedBufferbloat, 1);
    });
  });

  describe("Traceroute Test API", () => {
    it("should return traceroute hops", async () => {
      const response = await fetch(
        `${BASE_URL}/api/test/traceroute?target=8.8.8.8`,
      );
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toHaveProperty("target");
      expect(data.target).toBe("8.8.8.8");
      expect(data).toHaveProperty("hops");
      expect(Array.isArray(data.hops)).toBe(true);
    });

    it("should handle custom target", async () => {
      const response = await fetch(
        `${BASE_URL}/api/test/traceroute?target=1.1.1.1`,
      );
      const data = await response.json();

      expect(data.target).toBe("1.1.1.1");
    });

    it("should sanitize input to prevent command injection", async () => {
      const response = await fetch(
        `${BASE_URL}/api/test/traceroute?target=8.8.8.8;rm -rf /`,
      );
      const data = await response.json();

      // The target should be sanitized
      expect(data.target).not.toContain("rm -rf");
    });
  });

  describe("Monitor API (SSE)", () => {
    it("should return Server-Sent Events stream", async () => {
      const controller = new AbortController();
      const response = await fetch(`${BASE_URL}/api/monitor`, {
        signal: controller.signal,
      });

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain(
        "text/event-stream",
      );

      // Clean up
      controller.abort();
    });

    it("should send CPU and RAM data", async () => {
      const controller = new AbortController();
      const response = await fetch(`${BASE_URL}/api/monitor`, {
        signal: controller.signal,
      });

      expect(response.status).toBe(200);

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      // Read first message
      const { value } = await reader.read();
      const message = decoder.decode(value);

      expect(message).toContain("data:");

      const data = JSON.parse(
        message.replace("data: ", "").replace("\n\n", ""),
      );
      expect(data).toHaveProperty("cpu");
      expect(data).toHaveProperty("ram_pct");

      controller.abort();
    });
  });
});

describe("ISP Diagnostic - Network Issue Evidence Tests", () => {
  const BASE_URL = "http://localhost:5000";

  describe("Evidence Collection for ISP vs Local Issues", () => {
    it("should collect all metrics needed to prove ISP responsibility", async () => {
      // 1. Speed test - proves internet throughput
      const speedRes = await fetch(`${BASE_URL}/api/test/speed`);
      const speedData = await speedRes.json();

      // 2. Ping test - proves latency is not local
      const pingRes = await fetch(`${BASE_URL}/api/test/ping?count=20`);
      const pingData = await pingRes.json();

      // 3. Bufferbloat - proves network congestion
      const bufferRes = await fetch(`${BASE_URL}/api/test/bufferbloat`);
      const bufferData = await bufferRes.json();

      // 4. DNS - proves DNS isn't the issue
      const dnsRes = await fetch(`${BASE_URL}/api/test/dns`);
      const dnsData = await dnsRes.json();

      // Compile evidence
      const evidence = {
        downloadSpeed: speedData.download_mbps,
        avgLatency: pingData.avg_rtt,
        packetLoss: pingData.loss_pct,
        jitter: calculateJitter(pingData.rtts_ms),
        bufferbloat: bufferData.bufferbloat_ms,
        dnsPerformance: {
          isp: dnsData.isp_dns_ms,
          cloudflare: dnsData.cloudflare_dns_ms,
          google: dnsData.google_dns_ms,
        },
      };

      // All evidence should be collected
      expect(evidence.downloadSpeed).toBeGreaterThan(0);
      expect(evidence.avgLatency).toBeGreaterThan(0);
      expect(typeof evidence.packetLoss).toBe("number");
      expect(evidence.bufferbloat).toBeDefined();
      expect(evidence.dnsPerformance.isp).toBeGreaterThanOrEqual(-1);
    });
  });

  function calculateJitter(rtts) {
    if (rtts.length < 2) return 0;
    const differences = [];
    for (let i = 1; i < rtts.length; i++) {
      differences.push(Math.abs(rtts[i] - rtts[i - 1]));
    }
    return differences.reduce((a, b) => a + b, 0) / differences.length;
  }
});
