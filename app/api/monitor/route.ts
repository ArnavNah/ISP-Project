import { NextResponse } from "next/server";
import si from "systeminformation";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  let interval: NodeJS.Timeout | null = null;
  let isClosed = false;

  const stream = new ReadableStream({
    start(controller) {
      // Track controller state
      const checkController = () => {
        if (isClosed) return false;
        try {
          // Check if controller is still usable
          controller.enqueue(new Uint8Array(0));
          // Immediately close it again to restore state
          return true;
        } catch (e) {
          isClosed = true;
          return false;
        }
      };

      interval = setInterval(async () => {
        try {
          // Check if controller is still open before enqueueing
          if (isClosed) {
            clearInterval(interval!);
            return;
          }

          const cpu = await si.currentLoad();
          const mem = await si.mem();
          const net = await si.networkStats();

          const data = {
            cpu: cpu.currentLoad,
            ram_pct: (mem.active / mem.total) * 100,
            net: net.map((n) => ({
              iface: n.iface,
              rx_sec: n.rx_sec,
              tx_sec: n.tx_sec,
            })),
          };

          // Double-check before enqueueing
          if (!isClosed) {
            controller.enqueue(`data: ${JSON.stringify(data)}\n\n`);
          }
        } catch (e) {
          console.error("Monitor interval error:", e);
        }
      }, 500);

      req.signal.addEventListener("abort", () => {
        isClosed = true;
        if (interval) {
          clearInterval(interval);
        }
        try {
          controller.close();
        } catch (e) {
          // Controller may already be closed, ignore
        }
      });
    },
    cancel() {
      isClosed = true;
      if (interval) {
        clearInterval(interval);
      }
    },
  });

  return new NextResponse(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
