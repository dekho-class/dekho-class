// The whole picture library. The AI may only pick names from this list.
// OpenMoji pictures are CC BY-SA 4.0. vapour, rain, river and seed are our own.
export const PICTURES: Record<string, { file: string; urdu: string; meaning: string }> = {
  sun:      { file: "sun.svg",      urdu: "سورج",     meaning: "the sun: heat, light, daytime" },
  cloud:    { file: "cloud.svg",    urdu: "بادل",     meaning: "a cloud in the sky" },
  mountain: { file: "mountain.svg", urdu: "پہاڑ",     meaning: "a mountain, high ground" },
  sea:      { file: "sea.svg",      urdu: "سمندر",    meaning: "the sea, a large body of water" },
  moon:     { file: "moon.svg",     urdu: "چاند",     meaning: "the moon, night" },
  fish:     { file: "fish.svg",     urdu: "مچھلی",    meaning: "a fish" },
  sprout:   { file: "sprout.svg",   urdu: "پودا",     meaning: "a small young plant" },
  bird:     { file: "bird.svg",     urdu: "پرندہ",    meaning: "a bird" },
  tree:     { file: "tree.svg",     urdu: "درخت",     meaning: "a tree" },
  teapot:   { file: "teapot.svg",   urdu: "چائے دانی", meaning: "a teapot, hot water at home" },
  shirt:    { file: "shirt.svg",    urdu: "قمیض",     meaning: "a shirt, clothes" },
  vapour:   { file: "vapour.svg",   urdu: "بھاپ",     meaning: "water vapour or steam, rising" },
  rain:     { file: "rain.svg",     urdu: "بارش",     meaning: "raindrops, with no cloud" },
  river:    { file: "river.svg",    urdu: "دریا",     meaning: "a river, flowing water on land" },
  seed:     { file: "seed.svg",     urdu: "بیج",      meaning: "one seed" },
};
