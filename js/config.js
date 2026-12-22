'use strict';
// ============================================================
//  DEAD 180 — BALANCE CONFIG. Tune difficulty here only.
// ============================================================
const CONFIG = {
  RUN_LENGTH: 180,                 // seconds to win
  WORLD: { w: 2000, h: 1300 },     // arena size (world units)
  VIEW: { w: 1280, h: 800 },       // world units visible at zoom 1 (scaled to fit window)
  STORE_URL: 'https://chromewebstore.google.com/detail/hdlolmdjdjohincamphlhiaebikpfnfp',
  FINAL_ZOOM: 1.22,                // dynamic zoom during last 15 s

  player: {
    hp: 100, radius: 14, accel: 2600, maxSpeed: 285, friction: 9, hurtCooldown: 0.4,
    critChance: 0.12, critMult: 2.5,
    dash:  { speed: 820, time: 0.16, iframes: 0.28, cooldown: 1.15 },
    pulse: { radius: 175, force: 900, dmg: 1, cooldown: 2.6 },
    ult:   { cooldown: 50, dmg: 40, radius: 1100, startCharge: 0.35 },
  },

  // ---------- WEAPON PACKS ----------
  // blaster = infinite default. Others come from crates and have limited ammo, then revert to blaster.
  // dmg per projectile · pellets per shot · spread (rad, +-) · pierce = extra enemies hit · splash = rocket blast radius
  weapons: {
    blaster: { name: 'BLASTER',  icon: 'B',   color: '#e8e0b8', fireRate: 10,  dmg: 1,   speed: 1150, life: 0.7,  spread: 0.06, pierce: 1,  ammo: Infinity, kick: 22,  shake: 0.025, flash: 26 },
    shotgun: { name: 'SHOTGUN',  icon: 'SG',  color: '#c98a5a', fireRate: 1.7, dmg: 1.3, speed: 980,  life: 0.32, spread: 0.32, pierce: 0,  ammo: 26,  pellets: 8, kick: 260, shake: 0.18, flash: 46, knock: 260 },
    smg:     { name: 'SMG',      icon: 'SMG', color: '#6fb8c2', fireRate: 20,  dmg: 0.7, speed: 1250, life: 0.55, spread: 0.15, pierce: 0,  ammo: 260, kick: 14,  shake: 0.02,  flash: 20 },
    rail:    { name: 'RAILGUN',  icon: 'RG',  color: '#9c86bb', fireRate: 1.5, dmg: 7,   speed: 3200, life: 0.4,  spread: 0,    pierce: 99, ammo: 14,  kick: 300, shake: 0.3,  flash: 50, knock: 420 },
    rocket:  { name: 'ROCKETS',  icon: 'RPG', color: '#c05050', fireRate: 1.3, dmg: 2,   speed: 720,  life: 1.2,  spread: 0.02, pierce: 0,  ammo: 12,  kick: 180, shake: 0.12, flash: 40, splash: 120, splashDmg: 6 },
  },
  crates: { firstAt: 8, every: [13, 20], life: 14, nearMin: 170, nearMax: 420, bossDrops: true,
    weights: { shotgun: 1, smg: 1, rail: 0.7, rocket: 0.6 } },

  enemies: {
    runner:  { hp: 2,   speed: 158, dmg: 11, r: 13 },
    brute:   { hp: 16,  speed: 78,  dmg: 24, r: 22, armor: 0.55 },              // armor: non-crit damage reduction
    spitter: { hp: 5,   speed: 95,  dmg: 8,  r: 15, range: 340, fireCd: 2.2, projSpeed: 330 },
    mimic:   { hp: 3,   speed: 330, dmg: 30, r: 12, triggerDist: 85, blast: 75, fuse: 1.6 }, // fake health orb
    crawler: { hp: 1,   speed: 215, dmg: 6,  r: 9 },                                   // tiny swarmers
    bloater: { hp: 9,   speed: 55,  dmg: 18, r: 24, blast: 95, blastDmg: 22 },           // explodes on death (hurts you AND zombies), leaves acid
    screamer:{ hp: 6,   speed: 80,  dmg: 8,  r: 15, range: 420, screamCd: 5, screamR: 320, buff: 1.45, buffTime: 3 }, // speeds up nearby zombies
    shielder:{ hp: 8,   speed: 95,  dmg: 16, r: 18, shieldArc: 1.15, turn: 2.6 },        // blocks non-crit shots from the front; rail/rockets/pulse break through
    stalker: { hp: 4,   speed: 190, dmg: 20, r: 14, revealDist: 170 },                   // nearly invisible until close or hit
    boss:    { hp: 260, speed: 66,  dmg: 40, r: 44, armor: 0.3, chargeCd: 4.5, chargeSpeed: 560, summonCd: 6, volleyCd: 5 },
  },
  hpGrowth: 0.5,         // +50% enemy HP by 180 s (starts after 60 s)
  speedGrowth: 0.15,     // +15% enemy speed by 180 s
  spawnRise: 0.35,       // seconds a spawned enemy is harmless (readable telegraph)
  maxEnemies: 230,

  // LAN co-op scaling, per extra player
  coop: { rate: 0.6, events: 0.4, bossHp: 0.75, maxEnemiesPer: 60, revive: { time: 2.5, dist: 46, hp: 40 } },

  hazards: {
    acid: { dps: 22, r: 58, life: 7, fromPhase: 1 },   // spitter blobs leave acid from phase II
    slow: { r: 115, life: 12, mult: 0.45 },
  },
  healthOrb: { chance: 0.03, heal: 14, life: 10 },

  phases: [
    { start: 0,   name: 'PHASE I — WARM BLOOD' },
    { start: 60,  name: 'PHASE II — THE HORDE' },
    { start: 120, name: 'PHASE III — HELL' },
  ],

  // Spawn director keyframes (linearly interpolated). rate = spawn groups per second.
  director: [
    { t: 0,   rate: 1.1, flank: 0.15, w: { runner: 1 } },
    { t: 30,  rate: 1.8, flank: 0.25, w: { runner: 1, spitter: 0.12 } },
    { t: 45,  rate: 2.1, flank: 0.3,  w: { runner: 1, spitter: 0.15, crawler: 0.15 } },
    { t: 60,  rate: 2.4, flank: 0.35, w: { runner: 1, brute: 0.18, spitter: 0.2, mimic: 0.08, crawler: 0.2, bloater: 0.1 } },
    { t: 90,  rate: 3.0, flank: 0.45, w: { runner: 1, brute: 0.28, spitter: 0.28, mimic: 0.1, crawler: 0.25, bloater: 0.15, shielder: 0.15, screamer: 0.06 } },
    { t: 120, rate: 3.6, flank: 0.55, w: { runner: 1, brute: 0.35, spitter: 0.35, mimic: 0.12, crawler: 0.3, bloater: 0.2, shielder: 0.22, screamer: 0.1, stalker: 0.12 } },
    { t: 150, rate: 4.4, flank: 0.65, w: { runner: 1, brute: 0.45, spitter: 0.45, mimic: 0.14, crawler: 0.35, bloater: 0.25, shielder: 0.3, screamer: 0.14, stalker: 0.2 } },
    { t: 180, rate: 5.2, flank: 0.75, w: { runner: 1, brute: 0.5,  spitter: 0.5,  mimic: 0.15, crawler: 0.4, bloater: 0.3, shielder: 0.35, screamer: 0.16, stalker: 0.25 } },
  ],
  runnerGroup: [1, 3],   // runners spawn in packs
  crawlerGroup: [3, 6],  // crawlers spawn in swarms

  // Scripted chaos
  events: [
    { t: 20,  type: 'flank', count: 8 },
    { t: 45,  type: 'flank', count: 12 },
    { t: 52,  type: 'swarm', count: 22 },
    { t: 62,  type: 'slowzone', count: 2 },
    { t: 88,  type: 'phalanx', count: 8 },
    { t: 75,  type: 'horde', count: 28 },
    { t: 95,  type: 'slowzone', count: 3 },
    { t: 105, type: 'horde', count: 38 },
    { t: 122, type: 'boss' },
    { t: 128, type: 'stalkers', count: 6 },
    { t: 135, type: 'ring', count: 34 },
    { t: 142, type: 'swarm', count: 36 },
    { t: 148, type: 'boss' },
    { t: 155, type: 'slowzone', count: 4 },
    { t: 162, type: 'ring', count: 44 },
    { t: 168, type: 'boss' },
    { t: 173, type: 'ring', count: 52 },
  ],

  ranks: [
    { t: 0,   name: 'Snack' },
    { t: 20,  name: 'Fresh Meat' },
    { t: 45,  name: 'Walker Bait' },
    { t: 70,  name: 'Survivor' },
    { t: 100, name: 'Horde Breaker' },
    { t: 130, name: 'Hellwalker' },
    { t: 160, name: 'Reaper' },
    { t: 180, name: '180s Legend' },
  ],
};
