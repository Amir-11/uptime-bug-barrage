import { createFileRoute } from "@tanstack/react-router";
import { UptimeArcade } from "@/components/UptimeArcade";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Uptime Arcade — Production Defense" },
      {
        name: "description",
        content:
          "Protect a glowing production server from waves of 404s, expired SSL certificates, gateway errors, and memory leaks in this neon arcade defense game.",
      },
      { property: "og:title", content: "Uptime Arcade — Production Defense" },
      {
        property: "og:description",
        content:
          "Fire patches, deploy firewalls, and keep production alive. How long can you hold the core?",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: UptimeArcade,
});
