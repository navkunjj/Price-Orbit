import { categories } from "../src/data/catalog.js";
// First column is an inclusion test. The other columns are independent queries, not offsets.
const rules: [RegExp, ...string[]][] = [
  [
    /smartphone|mobile phone|iphone\s*\d|galaxy [asmfz]\d|redmi|oneplus|pixel \d|vivo [vy]|realme/i,
    "5G smartphones 128GB Samsung",
    "Apple iPhone 256GB",
    "OnePlus Redmi phones 5G",
    "Vivo Realme 8GB smartphones",
  ],
  [
    /laptop|macbook|thinkpad|vivobook|ideapad/i,
    "HP Dell i5 16GB laptop",
    "MacBook Air laptop",
    "Lenovo Ryzen laptop",
    "ASUS gaming laptop RTX",
  ],
  [
    /tablet|ipad|galaxy tab/i,
    "Android tablet 128GB",
    "Apple iPad WiFi",
    "Samsung Galaxy Tab",
  ],
  [
    /desktop|mini pc|imac|mac mini|all.in.one pc/i,
    "Intel i5 desktop computer",
    "Ryzen mini PC",
    "Apple Mac mini",
  ],
  [
    /headphone|headset|wh-?1000/i,
    "Sony wireless headphones",
    "JBL over ear headphones",
    "boAt headphones ANC",
  ],
  [
    /earbuds|airpods|tws|galaxy buds|ear buds/i,
    "boAt wireless earbuds TWS",
    "Apple AirPods",
    "OnePlus Buds ANC",
  ],
  [
    /smart ?watch|apple watch|galaxy watch/i,
    "Apple Watch GPS",
    "Samsung Galaxy Watch",
    "Noise smartwatch AMOLED",
  ],
  [
    /playstation|ps5|xbox|nintendo switch|gaming console/i,
    "Sony PS5 console",
    "Xbox Series X console",
    "Nintendo Switch console",
  ],
  [
    /controller|gamepad|gaming (mouse|headset|keyboard|steering wheel)/i,
    "DualSense wireless controller",
    "Logitech gaming mouse",
    "Xbox gamepad",
  ],
  [
    /\bmonitor\b|ultragear/i,
    "LG IPS monitor 27 inch",
    "Dell 4K monitor",
    "Samsung gaming monitor 144Hz",
  ],
  [
    /keyboard/i,
    "mechanical keyboard RGB",
    "Logitech wireless keyboard",
    "Keychron keyboard",
  ],
  [
    /\bmouse\b|mx master/i,
    "Logitech wireless mouse",
    "HP Bluetooth mouse",
    "Razer gaming mouse",
  ],
  [
    /graphics card|geforce|radeon rx|rtx \d/i,
    "NVIDIA GeForce RTX graphics card",
    "AMD Radeon RX graphics card",
    "ASUS RTX 8GB graphics card",
  ],
  [
    /processor|\bcpu\b|ryzen|intel core/i,
    "AMD Ryzen desktop processor",
    "Intel Core i7 processor",
    "Intel Core i5 desktop CPU",
  ],
  [
    /motherboard|mainboard/i,
    "ASUS AM5 motherboard",
    "MSI Intel motherboard",
    "Gigabyte B550 motherboard",
  ],
  [
    /\bram\b|dimm|ddr[345]/i,
    "Crucial DDR5 RAM 16GB",
    "Corsair 32GB DDR4 RAM",
    "Kingston laptop RAM",
  ],
  [
    /\bssd\b|\bhdd\b|hard (disk|drive)|solid state drive/i,
    "Samsung NVMe SSD 1TB",
    "WD external hard disk 2TB",
    "Crucial SATA SSD",
  ],
  [
    /camera|dslr|mirrorless|gopro|eos \w|alpha \d/i,
    "Sony mirrorless camera",
    "Canon DSLR camera",
    "Nikon mirrorless camera",
  ],
  [
    /speaker|soundbar|sound bar/i,
    "JBL Bluetooth speaker",
    "Sony soundbar",
    "boAt portable speaker",
  ],
  [
    /charger|charging adapter|power adapter/i,
    "USB C PD charger 65W",
    "Apple power adapter",
    "Samsung fast charger",
  ],
  [
    /power ?bank/i,
    "20000mAh power bank",
    "10000mAh power bank USB C",
    "Mi power bank",
  ],
  [
    /router|ethernet switch|range extender|network switch|mesh wi.?fi/i,
    "TP Link WiFi 6 router",
    "Netgear network switch",
    "WiFi range extender",
  ],
  [
    /webcam|usb.?c? hub|docking station|usb microphone|card reader/i,
    "Logitech webcam 1080p",
    "USB C hub HDMI",
    "USB microphone computer",
  ],
  [
    /smart (plug|bulb|switch|light|doorbell|lock)|echo dot|nest mini/i,
    "smart plug WiFi",
    "Philips smart bulb",
    "Amazon Echo Dot",
  ],

  [/\b(?:digital|led|lcd|sports?)\b.*watch|watch.*\bdigital\b/i],
  [/\banalog(?:ue)?\b.*watch|watch.*\banalog(?:ue)?\b/i],
  [/\b(?:earphones?|earbuds?|in.ear|headset)\b/i],
  [
    /\b(?:back cover|phone case|mobile cover|tempered glass|screen (?:guard|protector)|(?:mobile|phone|smartphone|tablet) (?:desk |table )?(?:stand|holder)|(?:case|cover|stand|holder) for (?:iphone|mobile|phone|samsung|realme|redmi|vivo|oppo|oneplus))\b/i,
  ],
  [
    /(?:usb|type.?c|lightning|charging|data).*cable|cable.*(?:usb|type.?c|lightning)/i,
  ],
  [/(?:desk|table|reading|study).*lamp|lamp.*(?:desk|table|reading|study)/i],
];
// Additional searches follow the same category order as the inclusion rules.
const rotation = [
  [
    "Motorola smartphone 5G",
    "Google Pixel 5G",
    "Nothing smartphone",
    "iQOO smartphone",
    "OPPO smartphone",
  ],
  [
    "Acer gaming laptop",
    "Dell Inspiron laptop",
    "HP Pavilion laptop",
    "MSI gaming laptop",
    "Lenovo ThinkPad laptop",
  ],
  [
    "Lenovo tablet",
    "Xiaomi tablet",
    "OnePlus tablet",
    "realme tablet",
    "Honor tablet",
  ],
  [
    "HP all in one desktop",
    "Dell Optiplex desktop",
    "Lenovo desktop computer",
    "ASUS mini PC",
    "Apple iMac",
  ],
  [
    "Bose headphones",
    "Sennheiser headphones",
    "Marshall headphones",
    "HyperX headset",
    "Audio Technica headphones",
  ],
  [
    "JBL earbuds",
    "realme TWS earbuds",
    "Noise earbuds",
    "Samsung Galaxy Buds",
    "Sony earbuds",
  ],
  [
    "Fire Boltt smartwatch",
    "Amazfit smartwatch",
    "boAt smartwatch",
    "Garmin smartwatch",
    "Fastrack smartwatch",
  ],
  [
    "handheld gaming console",
    "retro gaming console",
    "PS5 Slim console bundle",
    "Xbox Series S console",
    "Nintendo Switch OLED console",
  ],
  [
    "Razer gaming headset",
    "wireless gamepad",
    "gaming steering wheel",
    "Redgear controller",
    "gaming keyboard RGB",
  ],
  [
    "Acer gaming monitor",
    "BenQ monitor",
    "ASUS monitor",
    "MSI monitor",
    "Lenovo monitor",
  ],
  [
    "Dell keyboard",
    "HP keyboard",
    "Zebronics keyboard",
    "Razer keyboard",
    "Portronics keyboard",
  ],
  [
    "Dell mouse",
    "Lenovo mouse",
    "Microsoft mouse",
    "Portronics mouse",
    "Corsair mouse",
  ],
  [
    "MSI GeForce graphics card",
    "Zotac graphics card",
    "Gigabyte graphics card",
    "Sapphire Radeon RX",
    "Intel Arc graphics card",
  ],
  [
    "AMD Ryzen 9 processor",
    "Intel Core Ultra desktop processor",
    "AMD Ryzen 5 processor",
    "Intel Core i3 processor",
    "AMD Ryzen 7 processor",
  ],
  [
    "ASRock motherboard",
    "Gigabyte Z790 motherboard",
    "MSI B650 motherboard",
    "ASUS B760 motherboard",
    "X870 motherboard",
  ],
  [
    "G Skill RAM",
    "ADATA desktop RAM",
    "Corsair DDR5 RAM",
    "Kingston Fury DDR5 RAM",
    "Patriot RAM",
  ],
  [
    "Seagate hard drive",
    "SanDisk portable SSD",
    "Kingston NVMe SSD",
    "WD Black SSD",
    "Toshiba HDD",
  ],
  [
    "GoPro action camera",
    "Fujifilm camera",
    "Panasonic Lumix camera",
    "Canon EOS mirrorless camera",
    "Insta360 camera",
  ],
  [
    "Bose speakers",
    "Marshall speaker",
    "Zebronics soundbar",
    "Samsung soundbar",
    "Sony portable speaker",
  ],
  [
    "Anker GaN charger",
    "Portronics charger",
    "Belkin charger",
    "OnePlus charger",
    "Spigen charger",
  ],
  [
    "Ambrane power bank",
    "Portronics power bank",
    "Anker power bank",
    "Belkin power bank",
    "wireless magnetic power bank",
  ],
  [
    "D Link router",
    "Cisco network switch",
    "ASUS WiFi router",
    "TP Link ethernet switch",
    "Netgear WiFi router",
  ],
  [
    "Dell docking station",
    "USB card reader",
    "HP webcam",
    "Belkin USB hub",
    "Lenovo docking station",
  ],
  [
    "WiFi smart switch",
    "smart doorbell",
    "smart lock",
    "smart light",
    "Wipro smart bulb",
  ],
];
// A query's ceiling is checked against each returned offer, including enriched offers.
const budget: [string, string, number][] = [
  ["Digital watches", "Meesho digital watches", 400],
  ["Mobile accessories", "Shopsy Flipkart mobile phone stand", 299],
  ["Wired earphones", "Meesho wired earphones", 299],
  ["Mouse", "Shopsy Portronics wired mouse", 499],
  ["Digital watches", "Digital watches", 400],
  ["Analog watches", "Analog watches", 300],
  ["Wired earphones", "Wired earphones", 300],
  ["Mouse", "Computer mouse", 500],
  ["Mobile accessories", "Mobile accessories", 200],
  ["Speakers", "Bluetooth speakers", 1000],
  ["Smartwatches", "Budget smartwatches", 1500],
  ["Wireless earbuds", "Budget wireless earbuds TWS", 999],
  ["USB cables", "USB Type C charging cable", 199],
  ["Chargers", "Mobile USB charger", 499],
  ["Keyboards", "Wired computer keyboard", 499],
  ["LED desk lamps", "LED desk lamps", 499],
  ["Mobile accessories", "Mobile phone back cover", 199],
  ["Mobile accessories", "Mobile screen protector tempered glass", 199],
  ["Mobile accessories", "Mobile phone stand", 199],
  ["Computer accessories", "Computer accessories USB hub card reader", 499],
  ["Digital watches", "Digital wrist watches", 300],
  ["Analog watches", "Analog wrist watches", 400],
  ["Wired earphones", "3.5mm wired earphones with mic", 199],
  ["USB cables", "Micro USB data cable", 299],
  ["LED desk lamps", "LED study table lamp", 999],
];
export const budgetQueries = budget.map(([category, term, limit]) => ({
  category,
  q: term + " under " + limit + " rupees",
  limit,
}));
export const ceilings = new Map(budgetQueries.map((b) => [b.q, b.limit]));
export const queries = Object.fromEntries(
  categories.map((name, i) => [
    name,
    [
      ...budgetQueries.filter((b) => b.category === name).map((b) => b.q),
      ...(rules[i].slice(1) as string[]),
      ...(rotation[i] ?? []),
    ],
  ]),
);
const exclude =
  /\b(shirt|shoes?|clothing|perfume|lipstick|groceries|cosmetics?|chair|furniture|sofa|toy|poster|dummy|replica|sticker|replacement|skin|sleeve|bag|strap|manual|book|t.shirt|refurbished|renewed|used)\b/i;
export function supported(name: string, category: string) {
  const index = categories.indexOf(category);
  if (index < 0 || exclude.test(name) || !rules[index][0].test(name))
    return false;
  if (
    category !== "Mobile accessories" &&
    /\b(protector|screen guard|cover|case|stand|mount|tempered glass)\b/i.test(
      name,
    )
  )
    return false;
  if (category !== "USB cables" && /\bcables?\b/i.test(name)) return false;
  if (
    category.endsWith(" watches") &&
    /smart ?watch|wall clock|watch band|for .*watch|watch parts/i.test(name)
  )
    return false;
  if (
    category === "Wired earphones" &&
    (/wireless|bluetooth|tws/i.test(name) ||
      !/wired|3\.5\s*mm|type.?c|lightning/i.test(name))
  )
    return false;
  if (category === "LED desk lamps" && !/\bled\b/i.test(name)) return false;
  if (category === "Mouse" && /mouse\s*(pad|mat|feet|skates)/i.test(name))
    return false;
  if (index !== 19 && category !== "USB cables" && /\bcharger\b/i.test(name))
    return false;
  if (index !== 20 && /power ?bank/i.test(name)) return false;
  if (index === 7 && /controller|gamepad|headset|disc only/i.test(name))
    return false;
  if (
    [9, 12, 13, 14, 15, 16, 17].includes(index) &&
    /laptop|smartphone|gaming pc|mobile phone|desktop computer|iphone/i.test(
      name,
    )
  )
    return false;
  if (
    index === 0 &&
    /earbuds|headphones|tablet|watch|battery|adapter|compatible with|for (apple|samsung|iphone|oneplus)/i.test(
      name,
    )
  )
    return false;
  return true;
}
