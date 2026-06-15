# ISP Diagnostic Tool

A comprehensive network diagnostic tool that runs speed, ping, DNS, bufferbloat, and traceroute tests to help prove ISP issues vs local hardware problems. Generates PDF reports with analysis and recommendations.

## Features

- **Speed Test** — Measures download throughput using Cloudflare's speed test
- **Ping Burst** — Sends ICMP probes to measure latency, jitter, and packet loss
- **DNS Resolution** — Compares ISP default DNS vs Cloudflare (1.1.1.1) and Google (8.8.8.8)
- **Bufferbloat** — Detects latency spikes under load
- **Traceroute** — Maps the network path with per-hop latency
- **Hardware Monitor** — Tracks CPU/RAM usage during tests (proves your device is not the bottleneck)
- **Diagnosis Engine** — Automatically analyzes results and generates a health score
- **PDF Export** — Saves a formatted report with all metrics, findings, and recommendations

## Tech Stack

- **Framework:** Next.js 15 (App Router)
- **Language:** TypeScript
- **Styling:** Tailwind CSS 4
- **Charts:** Recharts
- **PDF:** jsPDF
- **AI:** Google Gemini (via `@google/genai`)

## Local Development

```bash
npm install
npm run dev
```

Set `GEMINI_API_KEY` in `.env.local` (not required for core diagnostic features).

## Tests

```bash
npm test
```

## Project Structure

```
app/                    # Next.js App Router
├── api/
│   ├── monitor/        # SSE endpoint for CPU/RAM monitoring
│   └── test/
│       ├── speed/      # Speed test endpoint
│       ├── ping/       # Ping burst endpoint
│       ├── dns/        # DNS resolution endpoint
│       ├── bufferbloat/ # Bufferbloat detection endpoint
│       └── traceroute/ # Traceroute endpoint
├── layout.tsx
├── page.tsx            # Main UI
└── globals.css
lib/
├── network-analysis.ts # Diagnosis engine logic
├── pdf-report.ts       # PDF generation
└── utils.ts            # Utility functions
hooks/
└── use-mobile.ts
tests/                  # Unit and API tests
```
