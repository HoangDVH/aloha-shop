"use client";

import type { CSSProperties } from "react";
import type { CampaignEffectDensity, CampaignEffectScope, CampaignEffectType, CampaignEffectUI } from "@/lib/campaign/campaignApi";

type Particle = {
  left: number;
  delay: number;
  dur: number;
  size: number;
  opacity?: number;
};

/**
 * Vị trí / nhịp rơi cố định (không random) để server và client render giống nhau.
 * 24 hạt được phân bố đều theo chiều ngang; mật độ thấp/vừa chỉ lấy 6..16 hạt đầu.
 */
const PARTICLES: Particle[] = [
  { left: 5, delay: 0, dur: 9.2, size: 11, opacity: 0.9 },
  { left: 17, delay: 3.2, dur: 11.4, size: 8, opacity: 0.78 },
  { left: 31, delay: 1.4, dur: 10.1, size: 10, opacity: 0.88 },
  { left: 46, delay: 5.1, dur: 12.2, size: 7, opacity: 0.72 },
  { left: 61, delay: 2.3, dur: 9.6, size: 11, opacity: 0.9 },
  { left: 74, delay: 6.4, dur: 11.8, size: 9, opacity: 0.8 },
  { left: 86, delay: 0.8, dur: 10.6, size: 8, opacity: 0.76 },
  { left: 94, delay: 4.2, dur: 12.6, size: 10, opacity: 0.85 },
  { left: 11, delay: 4.9, dur: 13.0, size: 6, opacity: 0.65 },
  { left: 24, delay: 0.4, dur: 10.8, size: 9, opacity: 0.82 },
  { left: 39, delay: 6.8, dur: 13.4, size: 7, opacity: 0.68 },
  { left: 53, delay: 2.9, dur: 9.8, size: 10, opacity: 0.86 },
  { left: 68, delay: 4.5, dur: 12.0, size: 6, opacity: 0.65 },
  { left: 81, delay: 1.7, dur: 10.4, size: 9, opacity: 0.8 },
  { left: 90, delay: 5.7, dur: 12.8, size: 7, opacity: 0.7 },
  { left: 14, delay: 7.2, dur: 11.2, size: 8, opacity: 0.75 },
  { left: 28, delay: 3.8, dur: 12.5, size: 6, opacity: 0.62 },
  { left: 42, delay: 1.1, dur: 10.3, size: 9, opacity: 0.84 },
  { left: 57, delay: 6.1, dur: 13.2, size: 7, opacity: 0.68 },
  { left: 71, delay: 0.2, dur: 9.9, size: 10, opacity: 0.88 },
  { left: 84, delay: 3.5, dur: 11.6, size: 6, opacity: 0.62 },
  { left: 97, delay: 2.1, dur: 12.1, size: 8, opacity: 0.74 },
  { left: 3, delay: 5.4, dur: 11.9, size: 7, opacity: 0.7 },
  { left: 49, delay: 7.6, dur: 12.9, size: 8, opacity: 0.76 },
];

const COUNTS: Record<CampaignEffectScope, Record<CampaignEffectDensity, number>> = {
  banner: { low: 6, medium: 10, high: 16 },
  page: { low: 10, medium: 16, high: 24 },
};

/** Chiến dịch cũ chưa có cấu hình `effect` giữ mặc định cánh hoa trên banner để không đổi hành vi đột ngột. */
export function resolveCampaignEffect(effect?: CampaignEffectUI): Required<CampaignEffectUI> {
  if (!effect) return { type: "petals", density: "medium", scope: "banner" };
  return {
    type: effect.type || "none",
    density: effect.density || "medium",
    scope: effect.scope || "banner",
  };
}

function particleClass(type: Exclude<CampaignEffectType, "none">, index: number): string {
  switch (type) {
    case "snow":
      return "aloha-fx-item aloha-fx-snow";
    case "tet":
      return index % 2 === 0 ? "aloha-fx-item aloha-fx-tet-mai" : "aloha-fx-item aloha-fx-tet-dao";
    case "sparkles":
      return "aloha-fx-item aloha-fx-sparkle";
    case "petals":
    default:
      return "aloha-fx-item aloha-petal";
  }
}

function particleSize(type: Exclude<CampaignEffectType, "none">, base: number, scope: CampaignEffectScope): number {
  if (type === "snow") return scope === "page" ? Math.max(5, base - 1) : base;
  if (type === "sparkles") return base + 2;
  return base;
}

export function CampaignEffect({
  effect,
  scope,
}: {
  effect?: CampaignEffectUI;
  scope: CampaignEffectScope;
}) {
  const cfg = resolveCampaignEffect(effect);
  if (cfg.type === "none" || cfg.scope !== scope) return null;

  const count = COUNTS[scope][cfg.density];
  const items = PARTICLES.slice(0, count);
  const mobileCap = Math.ceil(count / 2);

  const containerClass =
    scope === "page"
      ? "aloha-fx-layer pointer-events-none fixed inset-0 z-30 overflow-hidden"
      : "aloha-fx-layer aloha-petals pointer-events-none absolute inset-0 z-[1] overflow-hidden";

  return (
    <span className={containerClass} aria-hidden>
      {items.map((p, i) => {
        const size = particleSize(cfg.type as Exclude<CampaignEffectType, "none">, p.size, scope);
        const mobileHidden = scope === "page" && i >= mobileCap ? "hidden sm:block" : "";
        return (
          <span
            key={i}
            className={`${particleClass(cfg.type as Exclude<CampaignEffectType, "none">, i)} ${mobileHidden}`.trim()}
            style={
              {
                left: `${p.left}%`,
                width: size,
                height: size,
                animationDelay: `${p.delay}s`,
                animationDuration: `${scope === "page" ? (p.dur * 1.35).toFixed(1) : p.dur}s`,
                "--fx-opacity": p.opacity ?? 0.85,
              } as CSSProperties
            }
          />
        );
      })}
    </span>
  );
}
