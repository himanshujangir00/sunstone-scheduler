import React, { useEffect, useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { X, Copy, Check, Download, QrCode, ExternalLink } from "lucide-react";

export default function BatchQrModal({
  isOpen,
  onClose,
  batches = [],
  initialBatchId = "",
  notify,
}) {
  const [selectedBatchId, setSelectedBatchId] = useState(
    initialBatchId || batches[0]?.id || ""
  );
  const [copied, setCopied] = useState(false);
  const qrContainerRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      if (initialBatchId && batches.some((b) => b.id === initialBatchId)) {
        setSelectedBatchId(initialBatchId);
      } else if (!batches.some((b) => b.id === selectedBatchId)) {
        setSelectedBatchId(batches[0]?.id || "");
      }
      setCopied(false);
    }
  }, [isOpen, initialBatchId, batches, selectedBatchId]);

  if (!isOpen) return null;

  const selectedBatch = batches.find((b) => b.id === selectedBatchId) || batches[0];
  const origin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:5173";
  const studentUrl = `${origin}/?mode=student&batch=${encodeURIComponent(
    selectedBatch?.id || ""
  )}`;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(studentUrl);
      setCopied(true);
      notify?.("Student timetable link copied to clipboard.", "success");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      notify?.("Copy failed — please copy the link manually.", "error");
    }
  }

  function handleDownloadPng() {
    const qrCanvas = qrContainerRef.current?.querySelector("canvas");
    if (!qrCanvas) return;

    // Render a crisp branded PNG card for classroom notice boards / WhatsApp sharing
    const card = document.createElement("canvas");
    const width = 420;
    const height = 510;
    card.width = width;
    card.height = height;
    const ctx = card.getContext("2d");

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, width, height);

    // Sunstone Navy top header
    ctx.fillStyle = "#0B192C";
    ctx.fillRect(0, 0, width, 88);

    ctx.fillStyle = "#F59E0B";
    ctx.font = "bold 12px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SUNSTONE CAMPUS • STUDENT PORTAL", width / 2, 34);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 20px Inter, sans-serif";
    ctx.fillText(selectedBatch?.name || "Batch Timetable", width / 2, 64);

    // QR Code centered
    const qrSize = 280;
    const qrX = (width - qrSize) / 2;
    const qrY = 114;
    ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

    // Footer instruction
    ctx.fillStyle = "#475569";
    ctx.font = "600 13px Inter, sans-serif";
    ctx.fillText("Scan to open live weekly timetable & .ics sync", width / 2, 434);

    ctx.fillStyle = "#94A3B8";
    ctx.font = "11px Inter, sans-serif";
    ctx.fillText(
      `${selectedBatch?.program || ""} • Semester ${selectedBatch?.semester || ""}`,
      width / 2,
      462
    );

    const url = card.toDataURL("image/png");
    const a = document.createElement("a");
    const slug = (selectedBatch?.name || "batch")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-");
    a.href = url;
    a.download = `sunstone-qr-${slug}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    notify?.("Batch QR code PNG downloaded.", "success");
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-sunstone-navy/70 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
        {/* Sunstone Branded Modal Header */}
        <div className="px-6 py-4 bg-sunstone-navy text-white flex items-center justify-between border-b border-sunstone-navy-light">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-sunstone-navy-light border border-sunstone-gold/40 text-sunstone-gold">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm">Share Batch QR Code</h3>
              <p className="text-[11px] text-amber-200/90">
                Instant Read-Only Student Portal Deep Link
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-sunstone-navy-light text-slate-300 hover:text-white transition"
            aria-label="Close QR Modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Batch Selector */}
          <div>
            <label className="block text-xs font-semibold text-sunstone-navy mb-1.5">
              Select Student Batch
            </label>
            <select
              value={selectedBatch?.id || ""}
              onChange={(e) => setSelectedBatchId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-sunstone-navy"
            >
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.size} students)
                </option>
              ))}
            </select>
          </div>

          {/* QR Card */}
          <div className="flex flex-col items-center justify-center bg-slate-50 rounded-2xl border border-slate-200 p-5">
            <div
              ref={qrContainerRef}
              className="bg-white p-3 rounded-xl border-2 border-sunstone-navy/15 shadow-sm"
            >
              <QRCodeCanvas
                value={studentUrl}
                size={210}
                bgColor="#FFFFFF"
                fgColor="#0B192C"
                level="H"
                includeMargin={false}
              />
            </div>
            <div className="mt-3 text-center">
              <div className="font-bold text-sm text-sunstone-navy">
                {selectedBatch?.name || "Select a Batch"}
              </div>
              <div className="text-[11px] text-slate-500">
                Scan with any phone camera to view live schedule
              </div>
            </div>
          </div>

          {/* Copyable Student Link */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold text-slate-500">
              Direct Student Portal Link
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={studentUrl}
                onClick={(e) => e.target.select()}
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 text-[11px] font-mono text-slate-700"
              />
              <a
                href={studentUrl}
                target="_blank"
                rel="noreferrer"
                title="Open Student Link in New Tab"
                className="p-2 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-100 hover:text-sunstone-navy transition"
              >
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sunstone-navy hover:bg-sunstone-navy-light text-white text-xs font-bold transition"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-sunstone-gold" />
                  Copy Student Link
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sunstone-gold hover:bg-sunstone-gold-hover text-sunstone-navy text-xs font-bold transition"
            >
              <Download className="w-4 h-4" />
              Download QR PNG
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
