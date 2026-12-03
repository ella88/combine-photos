/**
 * Curated high-resolution demo photographs bundled in /public/samples.
 * Varied aspect ratios (3:2, 2:3, 4:3, 3:4, 3:2, 1:1) showcase free panning & cropping.
 */
const base = import.meta.env.BASE_URL;

export const SAMPLE_PHOTOS = [
  {
    id: 'sample-coastal',
    name: 'Coastal Path',
    url: `${base}samples/coastal-path.jpg`,
  },
  {
    id: 'sample-cafe',
    name: 'Morning Café',
    url: `${base}samples/morning-cafe.jpg`,
  },
  {
    id: 'sample-glasshouse',
    name: 'Glasshouse',
    url: `${base}samples/botanical-glasshouse.jpg`,
  },
  {
    id: 'sample-alley',
    name: 'Terracotta Alley',
    url: `${base}samples/terracotta-alley.jpg`,
  },
  {
    id: 'sample-alpine',
    name: 'Alpine Dusk',
    url: `${base}samples/alpine-dusk.jpg`,
  },
  {
    id: 'sample-citrus',
    name: 'Citrus Still Life',
    url: `${base}samples/citrus-still-life.jpg`,
  },
];
