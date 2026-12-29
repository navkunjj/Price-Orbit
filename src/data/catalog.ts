export const categories = [
  "Smartphones",
  "Laptops",
  "Tablets",
  "Desktop computers",
  "Headphones",
  "Wireless earbuds",
  "Smartwatches",
  "Gaming consoles",
  "Gaming accessories",
  "Monitors",
  "Keyboards",
  "Mouse",
  "Graphics cards",
  "Processors",
  "Motherboards",
  "RAM",
  "SSD and HDD",
  "Cameras",
  "Speakers",
  "Chargers",
  "Power banks",
  "Networking devices",
  "Computer accessories",
  "Smart home devices",
  "Digital watches",
  "Analog watches",
  "Wired earphones",
  "Mobile accessories",
  "USB cables",
  "LED desk lamps",
];
export const stores = ["Amazon India", "Flipkart", "Croma"].map((name) => ({
  name,
}));
export const collections = [
  {
    title: "Budget YouTube Setup",
    description: "Record and stabilise mobile video.",
    groups: [0, 22, 18],
  },
  {
    title: "Professional Podcast Setup",
    description: "Review audio and record interviews.",
    groups: [4, 17, 1],
  },
  {
    title: "Gaming Setup",
    description: "Build a gaming desk around a high refresh display.",
    groups: [7, 8, 9],
  },
  {
    title: "Student Coding Setup",
    description: "Pair a laptop with desktop input devices.",
    groups: [1, 10, 11],
  },
  {
    title: "Photography Essentials",
    description: "Capture, back up and edit photos.",
    groups: [17, 16, 1],
  },
  {
    title: "Video Editing Setup",
    description: "Edit on a desktop with headphones and an external display.",
    groups: [3, 4, 9],
  },
];
export const kitItems = <T extends { category: string }>(
  items: T[],
  groups: number[],
) =>
  groups.flatMap((i) =>
    items.filter((p) => p.category === categories[i]).slice(0, 1),
  );
