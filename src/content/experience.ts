export type Role = {
  role: string;
  org: string;
  orgNote?: string;
  start: string; // ISO month
  startLabel: string;
  summary: string;
  workSlug?: string;
};

export const EXPERIENCE: Role[] = [
  {
    role: "Flight Software Engineer",
    org: "ARC FLY",
    orgNote: "UAV startup, Kharar, Punjab",
    start: "2026-10",
    startLabel: "Oct 2026",
    summary:
      "I designed the ROS 2 safety layer between the onboard AI and an ArduPilot VTOL flight controller. It validates AI-generated goals and triggers failsafes on link loss, low battery, AI heartbeat loss and stale lidar, and it's proven in a headless SITL harness running 6 fault-injection scenarios. I also review teammates' pull requests.",
  },
  {
    role: "Co-founder & CTO",
    org: "One Mobility",
    start: "2026-06",
    startLabel: "Jun 2026",
    summary: "EV motorcycle rentals for gig riders in Delhi NCR.",
    workSlug: "one-mobility",
  },
  {
    role: "Freelance developer",
    org: "Local businesses, Patiala",
    start: "2026-05",
    startLabel: "May 2026",
    summary:
      "Websites, plus an LLM assistant for The A-Team Defence Academy that answers routine inquiries and escalates the rest to staff.",
  },
];
