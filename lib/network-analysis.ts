export interface SpeedTestResult {
  download_mbps?: number;
  duration?: number;
}

export interface PingTestResult {
  target?: string;
  sent?: number;
  lost?: number;
  loss_pct?: number;
  rtts_ms?: number[];
  avg_rtt?: number | null;
}

export interface DnsTestResult {
  domain?: string;
  isp_dns_ms?: number;
  cloudflare_dns_ms?: number;
  google_dns_ms?: number;
}

export interface BufferbloatTestResult {
  idle_rtts?: number[];
  loaded_rtts?: number[];
  avg_idle?: number;
  avg_loaded?: number;
  bufferbloat_ms?: number;
}

export interface TracerouteHop {
  hop?: number;
  ip?: string;
  rtt1?: string | number;
}

export interface TracerouteTestResult {
  target?: string;
  hops?: TracerouteHop[];
}

export interface DiagnosticResults {
  speed?: SpeedTestResult;
  ping?: PingTestResult;
  dns?: DnsTestResult;
  bufferbloat?: BufferbloatTestResult;
  traceroute?: TracerouteTestResult;
}

export type AnalysisSeverity = "good" | "warn" | "critical";
export type AnalysisConfidence = "low" | "medium" | "high";
export type AnalysisGrade =
  | "Excellent"
  | "Good"
  | "Degraded"
  | "Poor"
  | "Critical";

export interface DiagnosticFinding {
  severity: AnalysisSeverity;
  title: string;
  detail: string;
}

export interface DiagnosticAnalysis {
  hasEnoughData: boolean;
  score: number;
  grade: AnalysisGrade;
  confidence: AnalysisConfidence;
  summary: string;
  primaryDiagnosis: string;
  metrics: {
    jitterMs: number | null;
    latencySpreadMs: number | null;
    packetLossPct: number | null;
    dnsPenaltyMs: number | null;
    bufferbloatMs: number | null;
    routeSpikeCount: number;
    furthestHopLatencyMs: number | null;
  };
  findings: DiagnosticFinding[];
  recommendations: string[];
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function round(value: number | null): number | null {
  if (value === null) {
    return null;
  }

  return Math.round(value * 10) / 10;
}

function average(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function percentile(values: number[], target: number): number | null {
  if (values.length === 0) {
    return null;
  }

  const sorted = [...values].sort((left, right) => left - right);
  const position = (sorted.length - 1) * target;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);

  if (lower === upper) {
    return sorted[lower];
  }

  const weight = position - lower;
  return sorted[lower] * (1 - weight) + sorted[upper] * weight;
}

function calculateJitter(rtts: number[]): number | null {
  if (rtts.length < 2) {
    return null;
  }

  const deltas: number[] = [];

  for (let index = 1; index < rtts.length; index += 1) {
    deltas.push(Math.abs(rtts[index] - rtts[index - 1]));
  }

  return average(deltas);
}

function parseHopLatency(hop: TracerouteHop): number | null {
  if (typeof hop.rtt1 === "number" && Number.isFinite(hop.rtt1)) {
    return hop.rtt1;
  }

  if (typeof hop.rtt1 === "string") {
    const parsed = Number.parseFloat(hop.rtt1);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function calculateRouteSpikeCount(hops: TracerouteHop[]): number {
  let previousLatency: number | null = null;
  let spikes = 0;

  for (const hop of hops) {
    const latency = parseHopLatency(hop);

    if (latency === null) {
      continue;
    }

    if (previousLatency !== null && latency - previousLatency >= 35) {
      spikes += 1;
    }

    previousLatency = latency;
  }

  return spikes;
}

function calculateScoreGrade(score: number): AnalysisGrade {
  if (score >= 85) {
    return "Excellent";
  }

  if (score >= 70) {
    return "Good";
  }

  if (score >= 50) {
    return "Degraded";
  }

  if (score >= 30) {
    return "Poor";
  }

  return "Critical";
}

function buildSummary(
  grade: AnalysisGrade,
  primaryDiagnosis: string,
  score: number,
): string {
  const gradeText = grade.toLowerCase();
  return `Network health is ${gradeText} with a score of ${score}/100. Primary signal: ${primaryDiagnosis}.`;
}

function uniqueRecommendations(recommendations: string[]): string[] {
  return [...new Set(recommendations)];
}

export function analyzeDiagnosticResults(
  results: DiagnosticResults,
): DiagnosticAnalysis {
  const rtts = (results.ping?.rtts_ms ?? []).filter(isFiniteNumber);
  const tracerouteHops = results.traceroute?.hops ?? [];
  const tracerouteLatencies = tracerouteHops
    .map(parseHopLatency)
    .filter((value): value is number => value !== null);

  const jitterMs = round(calculateJitter(rtts));
  const p50 = percentile(rtts, 0.5);
  const p95 = percentile(rtts, 0.95);
  const latencySpreadMs =
    p50 !== null && p95 !== null ? round(Math.max(p95 - p50, 0)) : null;

  const avgLatency =
    isFiniteNumber(results.ping?.avg_rtt) ? results.ping.avg_rtt : null;
  const packetLossPct =
    isFiniteNumber(results.ping?.loss_pct) ? results.ping.loss_pct : null;
  const downloadMbps =
    isFiniteNumber(results.speed?.download_mbps)
      ? results.speed.download_mbps
      : null;
  const bufferbloatMs =
    isFiniteNumber(results.bufferbloat?.bufferbloat_ms)
      ? results.bufferbloat.bufferbloat_ms
      : null;
  const ispDnsMs =
    isFiniteNumber(results.dns?.isp_dns_ms) && results.dns.isp_dns_ms >= 0
      ? results.dns.isp_dns_ms
      : null;
  const publicDnsCandidates = [
    results.dns?.cloudflare_dns_ms,
    results.dns?.google_dns_ms,
  ].filter((value): value is number => isFiniteNumber(value) && value >= 0);
  const bestPublicDnsMs =
    publicDnsCandidates.length > 0
      ? Math.min(...publicDnsCandidates)
      : null;
  const dnsPenaltyMs =
    ispDnsMs !== null && bestPublicDnsMs !== null
      ? round(Math.max(ispDnsMs - bestPublicDnsMs, 0))
      : null;
  const routeSpikeCount = calculateRouteSpikeCount(tracerouteHops);
  const furthestHopLatencyMs =
    tracerouteLatencies.length > 0
      ? round(tracerouteLatencies[tracerouteLatencies.length - 1])
      : null;

  const evidenceCount = [
    avgLatency,
    packetLossPct,
    downloadMbps,
    bufferbloatMs,
    dnsPenaltyMs,
    furthestHopLatencyMs,
  ].filter((value) => value !== null).length;

  let score = 100;

  if (downloadMbps !== null) {
    if (downloadMbps < 25) {
      score -= 28;
    } else if (downloadMbps < 50) {
      score -= 18;
    } else if (downloadMbps < 100) {
      score -= 10;
    }
  }

  if (avgLatency !== null) {
    if (avgLatency >= 150) {
      score -= 25;
    } else if (avgLatency >= 90) {
      score -= 18;
    } else if (avgLatency >= 45) {
      score -= 10;
    }
  }

  if (packetLossPct !== null) {
    if (packetLossPct >= 5) {
      score -= 35;
    } else if (packetLossPct >= 1) {
      score -= 16;
    }
  }

  if (jitterMs !== null) {
    if (jitterMs >= 40) {
      score -= 20;
    } else if (jitterMs >= 20) {
      score -= 12;
    } else if (jitterMs >= 8) {
      score -= 6;
    }
  }

  if (latencySpreadMs !== null) {
    if (latencySpreadMs >= 50) {
      score -= 12;
    } else if (latencySpreadMs >= 20) {
      score -= 6;
    }
  }

  if (bufferbloatMs !== null) {
    if (bufferbloatMs >= 100) {
      score -= 25;
    } else if (bufferbloatMs >= 40) {
      score -= 15;
    } else if (bufferbloatMs >= 15) {
      score -= 8;
    }
  }

  if (dnsPenaltyMs !== null) {
    if (dnsPenaltyMs >= 80) {
      score -= 12;
    } else if (dnsPenaltyMs >= 30) {
      score -= 7;
    }
  }

  if (routeSpikeCount >= 3) {
    score -= 12;
  } else if (routeSpikeCount >= 1) {
    score -= 6;
  }

  score = Math.max(0, Math.min(100, score));

  const grade = calculateScoreGrade(score);
  const confidence: AnalysisConfidence =
    evidenceCount >= 5 ? "high" : evidenceCount >= 3 ? "medium" : "low";

  const findings: DiagnosticFinding[] = [];
  const recommendations: string[] = [];
  let primaryDiagnosis = "Awaiting more completed diagnostics";

  if (packetLossPct !== null && packetLossPct >= 2) {
    primaryDiagnosis = "Packet loss is high enough to cause visible instability";
    findings.push({
      severity: "critical",
      title: "Packet loss detected",
      detail: `${packetLossPct.toFixed(1)}% packet loss can break calls, gaming sessions, and file transfers.`,
    });
    recommendations.push(
      "Escalate packet loss to the ISP with repeated ping evidence over multiple times of day.",
    );
  } else if (bufferbloatMs !== null && bufferbloatMs >= 40) {
    primaryDiagnosis = "Latency rises sharply when the connection is under load";
    findings.push({
      severity: "critical",
      title: "Severe bufferbloat",
      detail: `Latency increased by ${bufferbloatMs.toFixed(1)} ms while the line was busy.`,
    });
    recommendations.push(
      "Enable router QoS or Smart Queue Management and retest while saturating the connection.",
    );
  } else if (dnsPenaltyMs !== null && dnsPenaltyMs >= 30) {
    primaryDiagnosis = "DNS lookups through the default resolver are slower than public DNS";
    findings.push({
      severity: "warn",
      title: "DNS resolver penalty",
      detail: `The ISP resolver is ${dnsPenaltyMs.toFixed(1)} ms slower than the best public option tested.`,
    });
    recommendations.push(
      "Switch one device to Cloudflare or Google DNS to confirm whether slow browsing is DNS-related.",
    );
  } else if (routeSpikeCount >= 2) {
    primaryDiagnosis = "Latency spikes appear across the routed path";
    findings.push({
      severity: "warn",
      title: "Route instability",
      detail: `${routeSpikeCount} large hop-to-hop latency jumps were detected in the traceroute path.`,
    });
    recommendations.push(
      "Capture traceroutes during the slowdown window and compare them against an off-peak baseline.",
    );
  } else if (avgLatency !== null && avgLatency >= 45) {
    primaryDiagnosis = "Base latency is elevated even without obvious loss";
    findings.push({
      severity: "warn",
      title: "Elevated latency",
      detail: `Average round-trip time is ${avgLatency.toFixed(1)} ms, which is higher than expected for a healthy line.`,
    });
    recommendations.push(
      "Test over Ethernet and compare against another destination to rule out Wi-Fi and remote host bias.",
    );
  } else if (downloadMbps !== null) {
    primaryDiagnosis = "Throughput is mostly healthy with no dominant failure signal";
    findings.push({
      severity: "good",
      title: "No dominant fault signal",
      detail: "Current measurements suggest the line is broadly stable under the sampled conditions.",
    });
  }

  if (jitterMs !== null && jitterMs >= 8) {
    findings.push({
      severity: jitterMs >= 20 ? "warn" : "good",
      title: "Jitter profile",
      detail: `Latency variation is ${jitterMs.toFixed(1)} ms between consecutive pings.`,
    });
  }

  if (latencySpreadMs !== null && latencySpreadMs >= 20) {
    findings.push({
      severity: latencySpreadMs >= 50 ? "warn" : "good",
      title: "Latency spread",
      detail: `The gap between median and p95 latency is ${latencySpreadMs.toFixed(1)} ms.`,
    });
  }

  if (downloadMbps !== null && downloadMbps < 50) {
    findings.push({
      severity: "warn",
      title: "Limited throughput",
      detail: `Measured download speed is ${downloadMbps.toFixed(1)} Mbps.`,
    });
    recommendations.push(
      "Run the speed test at different times of day to see whether throughput drops align with congestion periods.",
    );
  }

  if (furthestHopLatencyMs !== null && furthestHopLatencyMs >= 90) {
    findings.push({
      severity: "warn",
      title: "High end-to-end latency",
      detail: `The furthest traceroute hop reported roughly ${furthestHopLatencyMs.toFixed(1)} ms latency.`,
    });
  }

  if (recommendations.length === 0 && evidenceCount >= 3) {
    recommendations.push(
      "Retest on Ethernet and keep the exported report as a clean baseline for future ISP escalations.",
    );
  }

  return {
    hasEnoughData: evidenceCount >= 2,
    score,
    grade,
    confidence,
    summary: buildSummary(grade, primaryDiagnosis, score),
    primaryDiagnosis,
    metrics: {
      jitterMs,
      latencySpreadMs,
      packetLossPct: round(packetLossPct),
      dnsPenaltyMs,
      bufferbloatMs: round(bufferbloatMs),
      routeSpikeCount,
      furthestHopLatencyMs,
    },
    findings,
    recommendations: uniqueRecommendations(recommendations),
  };
}
