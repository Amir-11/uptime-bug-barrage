import { createFileRoute } from "@tanstack/react-router";
import { UptimeArcade } from "@/components/UptimeArcade";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Uptime Arcade — Production Defense" },
      {
        name: "description",
        content:
          "Learn the controls, study the threat guide, and protect a production server from waves of bugs in a bright, fast-paced arcade defense game.",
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
