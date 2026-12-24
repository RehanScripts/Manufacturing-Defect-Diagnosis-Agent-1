import { useMemo } from "react";
import { ScanLine } from "lucide-react";
import { imageUrl } from "@/lib/images";

export default function VisualInspectionPanel({ item }) {
  const { vision, image } = item;
  const box = vision?.bbox;
  const src = useMemo(() => imageUrl(image), [image]);

  return (
    <div className="panel h-fit overflow-hidden">
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <div className="flex items-center gap-2">
          <ScanLine className="h-3.5 w-3.5 text-[#2563EB]" />
          <p className="font-heading text-[12px] font-semibold text-[#0B2138]">Inspection image</p>
        </div>
        <span className="num text-[10.5px] text-muted-foreground">{item.componentId}</span>
      </div>

      <div className="flex justify-center bg-[#0B2138]">
        {/* The wrapper has the exact size of the picture, so the box lands on the right pixels. */}
        <div className="relative overflow-hidden">
          <img src={src} alt={`Inspection image for ${item.id}`} className="block max-h-[460px] w-auto max-w-full" />
          {box && (
            <div
              className="pointer-events-none absolute border-2 border-amber-400 shadow-[0_0_0_9999px_rgba(8,26,46,0.3)]"
              style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }}
            />
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[10.5px] text-muted-foreground">
        <span className="truncate">{image?.kind === "upload" ? image.name : "Simulated inspection camera"}</span>
        <span>
          {item.machineId} · {item.line}
        </span>
      </div>
    </div>
  );
}
