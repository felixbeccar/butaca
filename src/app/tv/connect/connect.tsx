"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

// Shown on the TV when it isn't signed in: a QR code the phone scans to approve.
export function Connect() {
  const [code, setCode] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;

    (async () => {
      const res = await fetch("/api/tv/pair/start", { method: "POST" });
      const { code } = (await res.json()) as { code: string };
      if (stop) return;
      const url = `${window.location.origin}/pair?code=${code}`;
      setCode(code);
      setQr(await QRCode.toDataURL(url, { margin: 1, width: 440, color: { dark: "#0b0b0f", light: "#ffffff" } }));

      const poll = async () => {
        const r = await fetch("/api/tv/pair/poll", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ code }),
        }).catch(() => null);
        const status = r ? ((await r.json()) as { status: string }).status : "pending";
        if (stop) return;
        if (status === "ok") window.location.replace("/tv");
        else if (status === "expired") setAttempt((a) => a + 1); // new code
        else timer = setTimeout(poll, 2000);
      };
      timer = setTimeout(poll, 2000);
    })();

    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [attempt]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-bg">
      <div className="flex items-center gap-[6vw] px-[6vw]">
        <div className="max-w-[45vw] space-y-[2.5vw]">
          <h1 className="text-[5vw] font-semibold tracking-tight">
            <span className="text-accent">●</span> Butaca
          </h1>
          <p className="text-[2.6vw] leading-snug text-muted">Scan the code with your phone to connect this TV.</p>
          {code && (
            <p className="text-[2vw] text-muted">
              Or open <span className="text-text">/pair</span> in Butaca and enter{" "}
              <span className="mt-[1vw] block font-mono text-[4vw] tracking-[0.2em] text-accent">{code}</span>
            </p>
          )}
        </div>
        <div className="flex h-[36vw] w-[36vw] shrink-0 items-center justify-center rounded-[2vw] bg-white p-[2vw]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {qr ? <img src={qr} alt="QR code" className="h-full w-full" /> : <span className="text-black">…</span>}
        </div>
      </div>
    </div>
  );
}
