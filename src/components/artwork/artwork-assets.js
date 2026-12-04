/**
 * The Sleeve artwork library.
 *
 * One entry per production asset name (collection.webp, scanner.webp, …), so a
 * supplied file can replace a URL here without touching a single screen. Every
 * image is an original render from the same family: translucent geometric
 * objects, softly iridescent glass, studio lighting.
 */
const BASE = "https://media.base44.com/images/public/6b1322856373f454ddea6726";

export const ARTWORK = {
  collection: `${BASE}/d8a6a06f663e01f8c0b6cc15213f4c9a_generated_image.png`,
  scanner: `${BASE}/1a170c16aad26f82836bb971159a63d3_generated_image.png`,
  discover: `${BASE}/1ae2a65222281261f99874017e912001_generated_image.png`,
  insights: `${BASE}/9f0049734afe5744cc6bb5477392197a_generated_image.png`,
  wishlist: `${BASE}/9158a051f76e9bd2cf91d49eee65901f_generated_image.png`,
  "empty-collection": `${BASE}/01da08fcb4d468c5ddd9c1ff99889d34_generated_image.png`,
  import: `${BASE}/2697c90491a65dfe3e25743cc891c81f_generated_image.png`,
  trade: `${BASE}/45eeab975127964abd1ef7f0946e55bf_generated_image.png`,
};

/** The iridescent glass app icon: a card inside a clear protective sleeve. */
export const APP_ICON = `${BASE}/57b467a7316090197d0b0a6624cf7b48_generated_image.png`;