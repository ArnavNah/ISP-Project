import jsPDF from "jspdf";

import type {
  DiagnosticAnalysis,
  DiagnosticResults,
} from "@/lib/network-analysis";

export interface MonitorSnapshot {
  time: string;
  cpu: number;
  ram: number;
}

interface PdfReportPayload {
  analysis: DiagnosticAnalysis;
  results: DiagnosticResults;
  monitorData: MonitorSnapshot[];
  logs: string[];
}

type MetricRow = {
  label: string;
  value: string;
};

export function saveDiagnosticPdf(payload: PdfReportPayload) {
  const doc = new jsPDF({
    orientation: "p",
    unit: "mm",
    format: "a4",
  });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const bottomLimit = pageHeight - margin;
  let cursorY = margin;

  const ensureSpace = (height: number) => {
    if (cursorY + height <= bottomLimit) {
      return;
    }

    doc.addPage();
    cursorY = margin;
  };

  const addSectionTitle = (title: string) => {
    ensureSpace(12);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text(title, margin, cursorY);
    cursorY += 4;

    doc.setDrawColor(226, 232, 240);
    doc.line(margin, cursorY, pageWidth - margin, cursorY);
    cursorY += 6;
  };

  const addParagraph = (text: string, fontSize = 10) => {
    const lines = doc.splitTextToSize(text, contentWidth);
    const lineHeight = fontSize * 0.45 + 1.3;
    ensureSpace(lines.length * lineHeight + 2);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(fontSize);
    doc.setTextColor(51, 65, 85);
    doc.text(lines, margin, cursorY);
    cursorY += lines.length * lineHeight + 2;
  };

  const addBulletList = (items: string[]) => {
    for (const item of items) {
      const lines = doc.splitTextToSize(item, contentWidth - 6);
      const lineHeight = 5;
      ensureSpace(lines.length * lineHeight + 2);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(51, 65, 85);
      doc.text("\u2022", margin, cursorY);
      doc.text(lines, margin + 4, cursorY);
      cursorY += lines.length * lineHeight + 1;
    }

    cursorY += 1;
  };

  const addMetricCards = (rows: MetricRow[]) => {
    const gap = 4;
    const columns = 2;
    const boxWidth = (contentWidth - gap) / columns;
    const boxHeight = 18;

    rows.forEach((row, index) => {
      if (index % columns === 0) {
        ensureSpace(boxHeight + 4);
      }

      const column = index % columns;
      const x = margin + column * (boxWidth + gap);
      const y = cursorY;

      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(x, y, boxWidth, boxHeight, 2, 2, "FD");

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text(row.label, x + 3, y + 6);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(15, 23, 42);
      doc.text(row.value, x + 3, y + 13);

      if (column === columns - 1 || index === rows.length - 1) {
        cursorY += boxHeight + gap;
      }
    });
  };

  const addSimpleTable = (
    headers: string[],
    rows: string[][],
    columnWidths: number[],
  ) => {
    const rowHeight = 6;
    const startX = margin;

    ensureSpace(rowHeight + 8);
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(226, 232, 240);
    doc.rect(startX, cursorY - 4, contentWidth, rowHeight + 2, "FD");

    let columnX = startX + 2;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    headers.forEach((header, index) => {
      doc.text(header, columnX, cursorY);
      columnX += columnWidths[index];
    });

    cursorY += rowHeight + 1;

    for (const row of rows) {
      ensureSpace(rowHeight + 3);
      columnX = startX + 2;
      doc.setFont("courier", "normal");
      doc.setFontSize(9);
      doc.setTextColor(30, 41, 59);
      row.forEach((cell, index) => {
        const text = truncateForColumn(doc, cell, columnWidths[index] - 2);
        doc.text(text, columnX, cursorY);
        columnX += columnWidths[index];
      });
      cursorY += rowHeight;
    }

    cursorY += 2;
  };

  const metrics = buildMetricRows(
    payload.results,
    payload.analysis,
    payload.monitorData,
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(15, 23, 42);
  doc.text("ISP Diagnostic Report", margin, cursorY);
  cursorY += 8;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(`Generated ${new Date().toLocaleString()}`, margin, cursorY);
  cursorY += 8;

  addParagraph(payload.analysis.summary, 11);

  addSectionTitle("Connection Summary");
  addMetricCards(metrics);

  addSectionTitle("Diagnosis");
  addParagraph(payload.analysis.primaryDiagnosis);
  if (payload.analysis.findings.length > 0) {
    addBulletList(
      payload.analysis.findings.map(
        (finding) => `${finding.title}: ${finding.detail}`,
      ),
    );
  }

  addSectionTitle("Recommended Next Steps");
  addBulletList(payload.analysis.recommendations);

  if (payload.results.dns) {
    addSectionTitle("DNS Results");
    addMetricCards([
      {
        label: "ISP DNS",
        value: formatMetric(payload.results.dns.isp_dns_ms, "ms"),
      },
      {
        label: "Cloudflare DNS",
        value: formatMetric(payload.results.dns.cloudflare_dns_ms, "ms"),
      },
      {
        label: "Google DNS",
        value: formatMetric(payload.results.dns.google_dns_ms, "ms"),
      },
      {
        label: "DNS Penalty",
        value: formatMetric(payload.analysis.metrics.dnsPenaltyMs, "ms"),
      },
    ]);
  }

  if ((payload.results.traceroute?.hops?.length ?? 0) > 0) {
    addSectionTitle("Traceroute");
    addSimpleTable(
      ["Hop", "IP Address", "RTT"],
      payload.results.traceroute!.hops!.map((hop, index) => [
        String(hop.hop ?? index + 1),
        hop.ip ?? "*",
        String(hop.rtt1 ?? "*"),
      ]),
      [18, 110, 30],
    );
  }

  if (payload.logs.length > 0) {
    addSectionTitle("Recent Execution Logs");
    addBulletList(payload.logs.slice(-12));
  }

  doc.save("isp-diagnostic-report.pdf");
}

function buildMetricRows(
  results: DiagnosticResults,
  analysis: DiagnosticAnalysis,
  monitorData: MonitorSnapshot[],
): MetricRow[] {
  const avgCpu = average(monitorData.map((entry) => entry.cpu));
  const avgRam = average(monitorData.map((entry) => entry.ram));

  return [
    {
      label: "Health Score",
      value: `${analysis.score}/100`,
    },
    {
      label: "Grade",
      value: analysis.grade,
    },
    {
      label: "Download Speed",
      value: formatMetric(results.speed?.download_mbps, "Mbps"),
    },
    {
      label: "Average Ping",
      value: formatMetric(results.ping?.avg_rtt, "ms"),
    },
    {
      label: "Packet Loss",
      value: formatMetric(results.ping?.loss_pct, "%"),
    },
    {
      label: "Bufferbloat",
      value: formatMetric(results.bufferbloat?.bufferbloat_ms, "ms"),
    },
    {
      label: "Jitter",
      value: formatMetric(analysis.metrics.jitterMs, "ms"),
    },
    {
      label: "Route Spikes",
      value: String(analysis.metrics.routeSpikeCount),
    },
    {
      label: "Average CPU",
      value: formatMetric(avgCpu, "%"),
    },
    {
      label: "Average RAM",
      value: formatMetric(avgRam, "%"),
    },
  ];
}

function truncateForColumn(doc: jsPDF, text: string, maxWidth: number) {
  if (doc.getTextWidth(text) <= maxWidth) {
    return text;
  }

  let truncated = text;

  while (
    truncated.length > 0 &&
    doc.getTextWidth(`${truncated}...`) > maxWidth
  ) {
    truncated = truncated.slice(0, -1);
  }

  return `${truncated}...`;
}

function average(values: number[]) {
  if (values.length === 0) {
    return null;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function formatMetric(value: number | null | undefined, suffix: string) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "--";
  }

  return `${Math.round(value * 10) / 10} ${suffix}`;
}
