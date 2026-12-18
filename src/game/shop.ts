export interface SkinDefinition {
  id: string;
  name: string;
  price: number;
  tagline: string;
  imageSrc: string;
  useSpriteInGame?: boolean;
  swatchPrimary: string;
  swatchSecondary: string;
  swatchAccent: string;
  hoodieColor: number;
  hoodieDarkColor: number;
  jeansColor: number;
  jeansDarkColor: number;
  shoeColor: number;
  shoeAccentColor: number;
  heelGlowColor: number;
  hairColor: number;
  hairHighlightColor: number;
  skinColor: number;
  metalness?: number;
  roughness?: number;
  capeColor?: number;
  beltColor?: number;
  ninjaAccent?: number;
  crown?: boolean;
}

export interface TrailDefinition {
  id: string;
  name: string;
  price: number;
  tagline: string;
  colors: number[]; // hex colors used for 3D trailing ribbon & sparks
  swatchCss: string; // CSS gradient preview for Shop UI
}

export interface ShopSaveData {
  totalCoins: number;
  unlockedSkins: string[];
  equippedSkin: string;
  unlockedTrails: string[];
  equippedTrail: string;
  lastFreeCoinsAdAt: number; // Unix ms timestamp of last +100 free coins claim
}

export const FREE_COINS_COOLDOWN_MS = 5 * 60 * 1000;

export const SKIN_CATALOG: SkinDefinition[] = [
  {
    id: 'classic',
    name: 'Street Runner',
    price: 0,
    tagline: 'Red hoodie & cyan-heel kicks',
    imageSrc: '/assets/aistudio/IMG_3232_68c91675.png',
    useSpriteInGame: false,
    swatchPrimary: '#DC2626',
    swatchSecondary: '#2B425C',
    swatchAccent: '#22D3EE',
    hoodieColor: 0xdc2626,
    hoodieDarkColor: 0xb91c1c,
    jeansColor: 0x2b425c,
    jeansDarkColor: 0x1e3046,
    shoeColor: 0x2563eb,
    shoeAccentColor: 0x38bdf8,
    heelGlowColor: 0x22d3ee,
    hairColor: 0x6b3e26,
    hairHighlightColor: 0x8b5434,
    skinColor: 0xf2b588,
  },
  {
    id: 'cyber_ninja',
    name: 'Cyber Ninja',
    price: 1000,
    tagline: 'Stealth armor with glowing cyan scarf',
    imageSrc: '/assets/aistudio/IMG_3238_5cf6781b.png',
    useSpriteInGame: true,
    swatchPrimary: '#0F172A',
    swatchSecondary: '#06B6D4',
    swatchAccent: '#67E8F9',
    hoodieColor: 0x0f172a,
    hoodieDarkColor: 0x020617,
    jeansColor: 0x1e293b,
    jeansDarkColor: 0x0f172a,
    shoeColor: 0x0f172a,
    shoeAccentColor: 0x06b6d4,
    heelGlowColor: 0x22d3ee,
    hairColor: 0x0f172a,
    hairHighlightColor: 0x0891b2,
    skinColor: 0x334155,
    metalness: 0.35,
    roughness: 0.38,
    ninjaAccent: 0x22d3ee,
  },
  {
    id: 'superhero',
    name: 'Superhero',
    price: 2500,
    tagline: 'Cobalt suit with flowing red cape',
    imageSrc: '/assets/aistudio/IMG_3239_ef2bb46b.png',
    useSpriteInGame: true,
    swatchPrimary: '#1D4ED8',
    swatchSecondary: '#DC2626',
    swatchAccent: '#FACC15',
    hoodieColor: 0x1d4ed8,
    hoodieDarkColor: 0x1e3a8a,
    jeansColor: 0x1e40af,
    jeansDarkColor: 0x172554,
    shoeColor: 0xdc2626,
    shoeAccentColor: 0xfacc15,
    heelGlowColor: 0xfde047,
    hairColor: 0x1e293b,
    hairHighlightColor: 0x334155,
    skinColor: 0xf2b588,
    capeColor: 0xdc2626,
    beltColor: 0xfacc15,
  },
  {
    id: 'golden_runner',
    name: 'Golden Champion',
    price: 5000,
    tagline: 'Gleaming gold hoodie & sneakers',
    imageSrc: '/assets/aistudio/IMG_3240_e989505f.png',
    useSpriteInGame: true,
    swatchPrimary: '#F59E0B',
    swatchSecondary: '#1E293B',
    swatchAccent: '#FEF08A',
    hoodieColor: 0xf59e0b,
    hoodieDarkColor: 0xb45309,
    jeansColor: 0x1e293b,
    jeansDarkColor: 0x0f172a,
    shoeColor: 0xfacc15,
    shoeAccentColor: 0xfef08a,
    heelGlowColor: 0xfef9c3,
    hairColor: 0x2b1d14,
    hairHighlightColor: 0x452f20,
    skinColor: 0xf2b588,
    metalness: 0.85,
    roughness: 0.2,
    crown: true,
  },
];

export const TRAIL_CATALOG: TrailDefinition[] = [
  {
    id: 'none',
    name: 'Classic Dust',
    price: 0,
    tagline: 'Crisp street puffs',
    colors: [0xf1f5f9, 0xe2e8f0],
    swatchCss: 'linear-gradient(90deg, #e2e8f0, #f8fafc)',
  },
  {
    id: 'cyan',
    name: 'Electric Cyan',
    price: 75,
    tagline: 'Neon speed streaks',
    colors: [0x22d3ee, 0x38bdf8, 0xe0f2fe],
    swatchCss: 'linear-gradient(90deg, #0284c7, #22d3ee, #bae6fd)',
  },
  {
    id: 'fire',
    name: 'Blazing Fire',
    price: 150,
    tagline: 'Molten flame sparks',
    colors: [0xef4444, 0xf97316, 0xfde047],
    swatchCss: 'linear-gradient(90deg, #dc2626, #f97316, #fde047)',
  },
  {
    id: 'rainbow',
    name: 'Neon Rainbow',
    price: 300,
    tagline: 'Full-spectrum dash ribbon',
    colors: [0xef4444, 0xf97316, 0xfacc15, 0x22c55e, 0x38bdf8, 0xec4899],
    swatchCss: 'linear-gradient(90deg, #ef4444, #facc15, #22c55e, #38bdf8, #ec4899)',
  },
  {
    id: 'gold',
    name: 'Golden Aura',
    price: 400,
    tagline: 'Shimmering coin sparks',
    colors: [0xf59e0b, 0xfacc15, 0xfef9c3],
    swatchCss: 'linear-gradient(90deg, #b45309, #facc15, #fef9c3)',
  },
];

const SHOP_STORAGE_KEY = 'street_dash_shop_v1';

export function loadShopData(): ShopSaveData {
  const fallback: ShopSaveData = {
    totalCoins: 0,
    unlockedSkins: ['classic'],
    equippedSkin: 'classic',
    unlockedTrails: ['none'],
    equippedTrail: 'none',
    lastFreeCoinsAdAt: 0,
  };

  try {
    const raw = window.localStorage.getItem(SHOP_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ShopSaveData>;
    const unlockedSkins = Array.isArray(parsed.unlockedSkins)
      ? Array.from(new Set(['classic', ...parsed.unlockedSkins]))
      : ['classic'];
    const unlockedTrails = Array.isArray(parsed.unlockedTrails)
      ? Array.from(new Set(['none', ...parsed.unlockedTrails]))
      : ['none'];
    const equippedSkin =
      typeof parsed.equippedSkin === 'string' && unlockedSkins.includes(parsed.equippedSkin)
        ? parsed.equippedSkin
        : 'classic';
    const equippedTrail =
      typeof parsed.equippedTrail === 'string' && unlockedTrails.includes(parsed.equippedTrail)
        ? parsed.equippedTrail
        : 'none';

    return {
      totalCoins:
        typeof parsed.totalCoins === 'number' && Number.isFinite(parsed.totalCoins)
          ? Math.max(0, Math.floor(parsed.totalCoins))
          : 0,
      unlockedSkins,
      equippedSkin,
      unlockedTrails,
      equippedTrail,
      lastFreeCoinsAdAt:
        typeof parsed.lastFreeCoinsAdAt === 'number' && Number.isFinite(parsed.lastFreeCoinsAdAt)
          ? Math.max(0, Math.floor(parsed.lastFreeCoinsAdAt))
          : 0,
    };
  } catch {
    return fallback;
  }
}

export function saveShopData(data: ShopSaveData): void {
  try {
    window.localStorage.setItem(SHOP_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

export function getSkinById(id: string): SkinDefinition {
  return SKIN_CATALOG.find((s) => s.id === id) ?? SKIN_CATALOG[0];
}

export function getTrailById(id: string): TrailDefinition {
  return TRAIL_CATALOG.find((t) => t.id === id) ?? TRAIL_CATALOG[0];
}
