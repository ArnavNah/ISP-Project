"use client";

import React, { useEffect, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  AlertTriangle,
  Download,
  FileText,
  Globe,
  Server,
} from "lucide-react";

import {
  analyzeDiagnosticResults,
  type AnalysisSeverity,
  type DiagnosticAnalysis,
  type DiagnosticResults,
} from "@/lib/network-analysis";
import {
  saveDiagnosticPdf,
  type MonitorSnapshot,
} from "@/lib/pdf-report";

type MonitorEventPayload = {
  cpu: number;
  ram_pct: number;
};

export default function App() {
  const [chartReady, setChartReady] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [running, setRunning] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [monitorData, setMonitorData] = useState<MonitorSnapshot[]>([]);
  const [results, setResults] = useState<DiagnosticResults>({});
  const analysis = analyzeDiagnosticResults(results);

  useEffect(() => {
    setChartReady(true);
  }, []);

  const log = (msg: string) =>
    setLogs((prev) => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`]);

  const runTests = async () => {
    setRunning(true);
    setLogs([]);
    setMonitorData([]);
    setResults({});

    log("Starting hardware monitor...");
    const eventSource = new EventSource("/api/monitor");

    eventSource.onmessage = (event) => {
      const data = JSON.parse(event.data) as MonitorEventPayload;
      setMonitorData((prev) => [
        ...prev.slice(-30),
        {
          time: new Date().toLocaleTimeString(),
          cpu: data.cpu,
          ram: data.ram_pct,
        },
      ]);
    };

    try {
      log("Running Speedtest...");
      const speedRes = (await fetch("/api/test/speed").then((response) =>
        response.json(),
      )) as NonNullable<DiagnosticResults["speed"]>;
      setResults((prev) => ({ ...prev, speed: speedRes }));
      log(`Speedtest complete: ${speedRes.download_mbps?.toFixed(2)} Mbps`);

      log("Running Ping Burst...");
      const pingRes = (await fetch("/api/test/ping?count=20").then((response) =>
        response.json(),
      )) as NonNullable<DiagnosticResults["ping"]>;
      setResults((prev) => ({ ...prev, ping: pingRes }));
      log(
        `Ping complete: ${pingRes.avg_rtt?.toFixed(2)} ms avg, ${pingRes.loss_pct}% loss`,
      );

      log("Running DNS Test...");
      const dnsRes = (await fetch("/api/test/dns").then((response) =>
        response.json(),
      )) as NonNullable<DiagnosticResults["dns"]>;
      setResults((prev) => ({ ...prev, dns: dnsRes }));
      log(
        `DNS complete: ISP=${dnsRes.isp_dns_ms}ms, Cloudflare=${dnsRes.cloudflare_dns_ms}ms`,
      );

      log("Running Bufferbloat Test...");
      const bufferRes = (await fetch("/api/test/bufferbloat").then(
        (response) => response.json(),
      )) as NonNullable<DiagnosticResults["bufferbloat"]>;
      setResults((prev) => ({ ...prev, bufferbloat: bufferRes }));
      log(
        `Bufferbloat complete: +${bufferRes.bufferbloat_ms?.toFixed(2)} ms under load`,
      );

      log("Running Traceroute...");
      const traceRes = (await fetch("/api/test/traceroute").then((response) =>
        response.json(),
      )) as NonNullable<DiagnosticResults["traceroute"]>;
      setResults((prev) => ({ ...prev, traceroute: traceRes }));
      log("Traceroute complete.");
    } catch (error) {
      log(`Error: ${String(error)}`);
    } finally {
      eventSource.close();
      setRunning(false);
      log("All tests completed.");
    }
  };

  const exportPDF = () => {
    if (!analysis.hasEnoughData) {
      return;
    }

    setExporting(true);
    log("Preparing PDF report...");

    try {
      saveDiagnosticPdf({
        analysis,
        results,
        monitorData,
        logs,
      });
      log("PDF report exported.");
    } catch (error) {
      console.error("PDF export failed:", error);
      log(`Error exporting PDF: ${String(error)}`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-neutral-50 p-8 font-sans text-neutral-900">
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="flex items-center justify-between rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-neutral-900">
              ISP Diagnostic Tool
            </h1>
            <p className="mt-1 text-neutral-500">
              Prove network issues are not your hardware&apos;s fault.
            </p>
          </div>
          <div className="flex gap-4">
            <button
              onClick={runTests}
              disabled={running}
              className="flex cursor-pointer items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
            >
              <Activity size={20} />
              {running ? "Running Tests..." : "Start Full Diagnostic"}
            </button>
            <button
              onClick={exportPDF}
              disabled={running || exporting || !analysis.hasEnoughData}
              className="flex cursor-pointer items-center gap-2 rounded-xl border border-neutral-300 bg-white px-6 py-3 font-medium text-neutral-700 transition-colors hover:bg-neutral-50 disabled:opacity-50"
            >
              <FileText size={20} />
              {exporting ? "Exporting..." : "Export PDF"}
            </button>
          </div>
        </header>

        <div className="space-y-8 rounded-2xl border border-neutral-200 bg-white p-8 shadow-sm">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              title="Download Speed"
              value={
                results.speed?.download_mbps
                  ? `${results.speed.download_mbps.toFixed(2)} Mbps`
                  : "--"
              }
              icon={<Download className="text-blue-500" />}
            />
            <MetricCard
              title="Avg Ping (8.8.8.8)"
              value={
                results.ping?.avg_rtt
                  ? `${results.ping.avg_rtt.toFixed(2)} ms`
                  : "--"
              }
              icon={<Globe className="text-emerald-500" />}
            />
            <MetricCard
              title="Bufferbloat"
              value={
                results.bufferbloat?.bufferbloat_ms
                  ? `+${results.bufferbloat.bufferbloat_ms.toFixed(2)} ms`
                  : "--"
              }
              icon={<AlertTriangle className="text-amber-500" />}
            />
            <MetricCard
              title="Packet Loss"
              value={
                results.ping?.loss_pct !== undefined
                  ? `${results.ping.loss_pct}%`
                  : "--"
              }
              icon={<Server className="text-rose-500" />}
            />
          </div>

          {analysis.hasEnoughData && <AnalysisPanel analysis={analysis} />}

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            <div className="space-y-4">
              <h3 className="border-b pb-2 text-lg font-semibold">
                Hardware Usage (Real-time)
              </h3>
              <div className="h-64">
                {chartReady ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={monitorData}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="#e5e5e5"
                      />
                      <XAxis dataKey="time" hide />
                      <YAxis domain={[0, 100]} />
                      <Tooltip />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="cpu"
                        stroke="#6366f1"
                        strokeWidth={2}
                        dot={false}
                        name="CPU %"
                      />
                      <Line
                        type="monotone"
                        dataKey="ram"
                        stroke="#10b981"
                        strokeWidth={2}
                        dot={false}
                        name="RAM %"
                      />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-neutral-200 bg-neutral-50 text-sm text-neutral-400">
                    Preparing chart canvas...
                  </div>
                )}
              </div>
              <p className="text-sm text-neutral-500">
                Low CPU/RAM during tests proves your device is not the
                bottleneck.
              </p>
            </div>

            <div className="space-y-4">
              <h3 className="border-b pb-2 text-lg font-semibold">
                DNS Resolution Time
              </h3>
              {results.dns ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between rounded-lg bg-neutral-50 p-3">
                    <span className="font-medium">ISP Default DNS</span>
                    <span className="font-mono">
                      {results.dns.isp_dns_ms} ms
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-neutral-50 p-3">
                    <span className="font-medium">Cloudflare (1.1.1.1)</span>
                    <span className="font-mono">
                      {results.dns.cloudflare_dns_ms} ms
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-neutral-50 p-3">
                    <span className="font-medium">Google (8.8.8.8)</span>
                    <span className="font-mono">
                      {results.dns.google_dns_ms} ms
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex h-full items-center justify-center text-neutral-400">
                  Waiting for test...
                </div>
              )}
            </div>
          </div>

          {results.traceroute && (
            <div className="space-y-4">
              <h3 className="border-b pb-2 text-lg font-semibold">
                Traceroute (Multi-hop Latency)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-neutral-50 text-xs uppercase text-neutral-500">
                    <tr>
                      <th className="rounded-tl-lg px-4 py-3">Hop</th>
                      <th className="px-4 py-3">IP Address</th>
                      <th className="rounded-tr-lg px-4 py-3">RTT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {results.traceroute.hops?.map((hop, index) => {
                      const latency = Number.parseFloat(String(hop.rtt1));
                      const toneClass = Number.isFinite(latency)
                        ? latency > 100
                          ? "bg-rose-100 text-rose-700"
                          : latency > 50
                            ? "bg-amber-100 text-amber-700"
                            : "bg-emerald-100 text-emerald-700"
                        : "bg-neutral-100 text-neutral-500";

                      return (
                        <tr
                          key={`${hop.hop ?? index}-${hop.ip ?? "unknown"}`}
                          className="border-b border-neutral-100 last:border-0"
                        >
                          <td className="px-4 py-3 font-mono">
                            {hop.hop || index + 1}
                          </td>
                          <td className="px-4 py-3 font-mono">
                            {hop.ip || "*"}
                          </td>
                          <td className="px-4 py-3 font-mono">
                            <span className={`rounded-md px-2 py-1 ${toneClass}`}>
                              {hop.rtt1 || "*"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="space-y-4">
            <h3 className="border-b pb-2 text-lg font-semibold">
              Execution Logs
            </h3>
            <div className="h-48 overflow-y-auto rounded-xl bg-neutral-900 p-4 font-mono text-sm text-emerald-400">
              {logs.length === 0 && (
                <span className="text-neutral-500">
                  Ready to start tests...
                </span>
              )}
              {logs.map((entry, index) => (
                <div key={`${entry}-${index}`}>{entry}</div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function AnalysisPanel({ analysis }: { analysis: DiagnosticAnalysis }) {
  return (
    <section className="space-y-6 rounded-2xl border border-neutral-200 bg-neutral-50 p-6">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-2">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-neutral-500">
            Diagnosis Engine
          </p>
          <h3 className="text-2xl font-semibold text-neutral-900">
            {analysis.primaryDiagnosis}
          </h3>
          <p className="max-w-2xl text-sm text-neutral-600">
            {analysis.summary}
          </p>
        </div>
        <div className="rounded-2xl bg-white px-6 py-5 text-right shadow-sm">
          <p className="text-sm font-medium text-neutral-500">Health Score</p>
          <div className="mt-1 text-4xl font-bold text-neutral-900">
            {analysis.score}
          </div>
          <p className="text-sm text-neutral-600">
            {analysis.grade} confidence: {analysis.confidence}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <AnalysisMetricCard
          label="Jitter"
          value={formatMetric(analysis.metrics.jitterMs, "ms")}
          hint="Consecutive ping variation"
        />
        <AnalysisMetricCard
          label="Latency Spread"
          value={formatMetric(analysis.metrics.latencySpreadMs, "ms")}
          hint="p95 minus median latency"
        />
        <AnalysisMetricCard
          label="DNS Penalty"
          value={formatMetric(analysis.metrics.dnsPenaltyMs, "ms")}
          hint="ISP DNS vs best public DNS"
        />
        <AnalysisMetricCard
          label="Route Spikes"
          value={String(analysis.metrics.routeSpikeCount)}
          hint="Large hop-to-hop latency jumps"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <h4 className="text-sm font-semibold uppercase tracking-[0.18em] text-neutral-500">
            Key Findings
          </h4>
          {analysis.findings.map((finding) => (
            <div
              key={`${finding.title}-${finding.detail}`}
              className="rounded-xl border border-neutral-200 bg-white p-4"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="font-semibold text-neutral-900">{finding.title}</p>
                <SeverityBadge severity={finding.severity} />
              </div>
              <p className="mt-2 text-sm text-neutral-600">{finding.detail}</p>
            </div>
          ))}
        </div>

        <div className="space-y-3">
          <h4 className="text-sm font-semibold uppercase tracking-[0.18em] text-neutral-500">
            Recommended Next Steps
          </h4>
          <div className="space-y-3">
            {analysis.recommendations.map((recommendation) => (
              <div
                key={recommendation}
                className="rounded-xl border border-neutral-200 bg-white p-4 text-sm text-neutral-700"
              >
                {recommendation}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function AnalysisMetricCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
      <p className="text-sm font-medium text-neutral-500">{label}</p>
      <p className="mt-2 text-2xl font-bold text-neutral-900">{value}</p>
      <p className="mt-1 text-xs text-neutral-500">{hint}</p>
    </div>
  );
}

function SeverityBadge({ severity }: { severity: AnalysisSeverity }) {
  const classes =
    severity === "critical"
      ? "bg-rose-100 text-rose-700"
      : severity === "warn"
        ? "bg-amber-100 text-amber-700"
        : "bg-emerald-100 text-emerald-700";

  return (
    <span
      className={`rounded-full px-2.5 py-1 text-xs font-semibold uppercase tracking-wide ${classes}`}
    >
      {severity}
    </span>
  );
}

function formatMetric(value: number | null, suffix: string): string {
  if (value === null) {
    return "--";
  }

  return `${value.toFixed(1)} ${suffix}`;
}

function MetricCard({
  title,
  value,
  icon,
}: {
  title: string;
  value: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-4 rounded-xl border border-neutral-100 bg-neutral-50 p-5">
      <div className="rounded-lg bg-white p-3 shadow-sm">{icon}</div>
      <div>
        <p className="text-sm font-medium text-neutral-500">{title}</p>
        <p className="mt-1 text-2xl font-bold text-neutral-900">{value}</p>
      </div>
    </div>
  );
}
