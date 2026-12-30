// Optional image sprites for Hunt the Wumpus. Every sprite left out of the manifest is drawn with simple
// placeholder shapes instead (see render.ts), so the game works with none at all.
//
// To use your own art, put PNGs in public/games/hunt-the-wumpus/ and add a line here per sprite, e.g.
//   hunter: '/games/hunt-the-wumpus/hunter.png',
//
// Sizes and orientation (square, any resolution; they're scaled to a 64px tile, without smoothing so pixel
// art stays crisp. 128px tiles map to whole screen pixels on a Retina display):
//   room               a room's floor and walls, no exits
//   room-exit          one exit out of a room: from the top edge down to the room's rim. Turned for each
//                      exit and drawn under the room. Two rooms side by side meet with their exits
//   corridor-straight  a passage running top to bottom. Only used, in halves, if room-exit is missing
//   corridor-curve     one curved passage joining the top edge to the right edge. It's turned for the
//                      other corners, and a cell with two passages draws it twice in opposite corners
//   slime, blood       transparent overlays drawn on top of a room
//   pit                a slime pit, drawn on top of a room
//   hunter, bat, wumpus  characters, drawn at 36px (just over half a tile, inside a room's rim), centred
//   reticle            the firing reticle (arrows up, right, down and left), drawn over the hunter at full
//                      tile size. Arrows pointing where there's no passage are dimmed
//   menu-background    a full scene behind the menus (any size; it's scaled to cover the canvas and cropped
//                      at the sides, so keep what matters near the middle). Not a tile

export type SpriteName =
  | 'hunter'
  | 'room'
  | 'room-exit'
  | 'corridor-straight'
  | 'corridor-curve'
  | 'slime'
  | 'blood'
  | 'pit'
  | 'bat'
  | 'wumpus'
  | 'reticle'
  | 'menu-background';

const DIR = '/games/hunt-the-wumpus';

export const spriteFiles: Partial<Record<SpriteName, string>> = {
  hunter: `${DIR}/hunter.png`,
  room: `${DIR}/room.png`,
  'room-exit': `${DIR}/room-exit.png`,
  'corridor-straight': `${DIR}/corridor-straight.png`,
  'corridor-curve': `${DIR}/corridor-curve.png`,
  slime: `${DIR}/slime.png`,
  blood: `${DIR}/blood.png`,
  pit: `${DIR}/pit.png`,
  bat: `${DIR}/bat.png`,
  wumpus: `${DIR}/wumpus.png`,
  reticle: `${DIR}/reticle.png`,
  'menu-background': `${DIR}/menu-background.png`,
};

export type Sprites = Map<SpriteName, HTMLImageElement>;

/** Starts loading every sprite in the manifest. Each one is used once it has loaded; onLoad redraws. */
export function loadSprites(onLoad: () => void): Sprites {
  const sprites: Sprites = new Map();
  for (const [name, src] of Object.entries(spriteFiles) as [SpriteName, string][]) {
    const img = new Image();
    img.addEventListener('load', () => {
      sprites.set(name, img);
      onLoad();
    });
    img.src = src;
  }
  return sprites;
}
