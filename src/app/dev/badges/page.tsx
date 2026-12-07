import { notFound } from "next/navigation";
import { BADGES, emblem } from "@/lib/badge";

export default function DevBadges() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className="space-y-8 bg-white p-8">
      {Object.entries(BADGES).map(([k, f]) => (
        <div key={k} className="flex items-center gap-10">
          <span className="w-16 text-sm">{k}</span>
          <span dangerouslySetInnerHTML={{ __html: f("2,184") }} />
          <span style={{ zoom: 2 }} dangerouslySetInnerHTML={{ __html: f("2,184") }} />
        </div>
      ))}
      <div className="flex items-center gap-10">
        <span className="w-16 text-sm">emblem</span>
        <span dangerouslySetInnerHTML={{ __html: emblem("2,184", 96) }} />
        <span dangerouslySetInnerHTML={{ __html: emblem("2,184", 200) }} />
      </div>
    </div>
  );
}
