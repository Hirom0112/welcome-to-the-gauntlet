// ===========================================================================
//  CHARACTER CONFIG
//  Edit taglines, hype phrases, super names, etc. HERE — not in scene code.
//  Real sprite sheets: drop into /public/assets/sprites/<key>/ and set
//  `spriteSheet` below. Until then, fighters render as colored boxes.
// ===========================================================================

export const characters = {
  jon: {
    key: 'jon',
    name: 'Jon',
    tagline: "That's Low T vibes bro",
    entryQuote: "You smell that? That's HIGH T, baby.",
    // Quotable voice pack (entry shows on round start, win on victory, trash on a
    // taunt, ko when knocked out). Keep short — they render as on-screen text.
    voice: {
      entry: "You smell that? That's HIGH T, baby.",
      win: 'GG EZ — now go drink your milk, bro.',
      trash: "That's some Low-T footwork right there.",
      ko: 'Nooo… not my Robux!',
    },
    color: 0xf2f2f2, // white tee placeholder body (blond hair drawn on top)
    accentColor: 0x3a6ea5, // blue jeans
    superName: 'HIGH-T HULKOUT',
    superDescription: 'Bulks up Broly-style. 1.5x damage for 8 seconds.',
    hypePhrase: 'Squeak squeak, get rekt.',
    signatureItem: 'Squeaky white sneakers',
    // FAST / SHORT / MOBILE: quick walk + high jump, snappy attacks, short reach,
    // lighter (gets knocked around more), no armor.
    stats: { speed: 240, jumpPower: 560, weight: 0.95 },
    combat: { startupMul: 0.8, recoveryMul: 0.82, reachMul: 0.96, dmgMul: 1.04, kbTakenMul: 1.08, armor: false },

    // --- character flavor mechanics ---
    squeaks: true, // squeaky shoes: every step squeaks
    hair: { color: 0xf4d35e, highlight: 0xfff0a8 }, // flowing blond Hemsworth hair
    special: {
      name: 'RELEASE THE HAMSTERS',
      cooldown: 6500, // ms
    },
    taunt: {
      name: 'ROBUX FLEX',
      meterGain: 12,
      cooldown: 2500, // ms
    },

    // Real PixelLab art (loaded in BootScene). `spriteSheet` is the in-battle
    // texture key; `portrait` is the bust used by character cards.
    spriteSheet: 'jon_fight',
    portrait: 'jon_portrait',
    animated: true, // packed PixelLab animation sheet (assets/sprites/jon/anim/) is present



    // Display bars for the React character-select cards (0–100).
    bars: { power: 85, speed: 60, defense: 70, special: 75 },
  },

  jevic: {
    key: 'jevic',
    name: 'Jevic',
    tagline: 'Good is the enemy of great.',
    entryQuote: 'Good is the enemy of great.',
    color: 0xc8965a, // warm tan athletic polo
    accentColor: 0x1c2230, // dark navy pants
    superName: 'ALLEY-OOP SLAM',
    superDescription:
      'Leaps off-screen, an alley-oop pass arcs in, and he posterizes you on the way down. 30 damage.',
    hypePhrase: 'GOOD IS THE ENEMY OF GREAT.',
    victoryLine: "That's a wrap. Hit the showers.",
    trashTalk: "Drop and give me twenty — then we'll talk.",
    voice: {
      entry: 'Good is the enemy of great.',
      win: "That's a wrap. Hit the showers.",
      trash: "Drop and give me twenty — then we'll talk.",
      ko: '…we will review the tape.',
    },
    signatureItem: 'whistle on lanyard',

    // SLOW / LONG / ARMORED: heavy and ponderous, low jump, slow but long-reaching
    // hard hits, takes far less knockback, and powers through light pokes during
    // his heavy attacks (super armor).
    stats: { speed: 178, jumpPower: 470, weight: 1.16 },
    combat: { startupMul: 1.16, recoveryMul: 1.12, reachMul: 1.14, dmgMul: 1.05, kbTakenMul: 0.82, armor: true },

    // --- character flavor mechanics ---
    attackSound: 'basketball_bounce', // accent on light/heavy
    hitSound: 'coach_grunt_hit', // accent when taking damage
    special: {
      name: 'SUMMON THE SQUAD',
      cooldown: 8500, // ms
    },
    taunt: {
      name: 'COACH’S PEP TALK',
      meterGain: 10,
      cooldown: 2500, // ms
    },

    // Real PixelLab art (loaded in BootScene).
    spriteSheet: 'jevic_fight',
    portrait: 'jevic_portrait',
    animated: true, // packed PixelLab animation sheet (assets/sprites/jevic/anim/) is present


    // Display bars for the React character-select cards (0–100).
    bars: { power: 70, speed: 50, defense: 90, special: 80 },
  },
};

// Ordered list for the character-select carousel.
export const characterOrder = ['jon', 'jevic'];
