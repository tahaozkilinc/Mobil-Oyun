/**
 * The customers: one per house. Looks are parameters for the procedural portrait (see
 * ui/portraits.ts); names and stories live in i18n/stories.ts.
 */

export type HairStyle =
  | 'short'
  | 'bun'
  | 'long'
  | 'ponytail'
  | 'curly'
  | 'scarf'
  | 'bald'
  | 'cap'
  | 'braids'
  | 'topknot'
  | 'sunhat'
  | 'wavy';
export type FacialHair = 'none' | 'mustache' | 'beard' | 'stubble';
/** A small extra that makes a face recognisable at a glance. */
export type Accessory = 'none' | 'hoops' | 'flower' | 'headphones' | 'freckles';

export type Expression =
  'neutral' | 'happy' | 'delighted' | 'laugh' | 'surprised' | 'thinking' | 'worried' | 'wink';

export const EXPRESSIONS: readonly Expression[] = [
  'neutral',
  'happy',
  'delighted',
  'laugh',
  'surprised',
  'thinking',
  'worried',
  'wink',
];

export interface CustomerLook {
  readonly skin: string;
  readonly hair: string;
  readonly style: HairStyle;
  readonly facial: FacialHair;
  readonly glasses: boolean;
  readonly shirt: string;
  /** Background disc colour. */
  readonly backdrop: string;
  readonly elder: boolean;
  readonly accessory: Accessory;
}

const SKIN = {
  fair: '#fbe0cc',
  light: '#f6d2b4',
  warm: '#eab58f',
  tan: '#d39a6e',
  deep: '#a86f4a',
  rich: '#7d4c2f',
} as const;
const HAIR = {
  black: '#2b2124',
  brown: '#6b4026',
  chestnut: '#9a5a2c',
  auburn: '#b0472c',
  blond: '#e0b55a',
  gray: '#b9b6b2',
  white: '#ecebe7',
} as const;

const look = (l: Partial<CustomerLook> & Pick<CustomerLook, 'style' | 'shirt'>): CustomerLook => ({
  skin: SKIN.warm,
  hair: HAIR.brown,
  facial: 'none',
  glasses: false,
  backdrop: '#6b98f2',
  elder: false,
  accessory: 'none',
  ...l,
});

/** Index = house index. */
export const CUSTOMERS: readonly CustomerLook[] = [
  look({ style: 'bun', hair: HAIR.gray, glasses: true, shirt: '#d32f36', elder: true, skin: SKIN.light }),
  look({ style: 'short', hair: HAIR.black, facial: 'mustache', shirt: '#2457c5', backdrop: '#8be8df' }),
  look({ style: 'ponytail', hair: HAIR.chestnut, shirt: '#1fb5b0', backdrop: '#ffe38f', skin: SKIN.light }),
  look({ style: 'cap', hair: HAIR.black, facial: 'beard', shirt: '#6b4026', backdrop: '#ffad6b' }),
  look({ style: 'scarf', hair: '#1b9150', shirt: '#f5b82e', backdrop: '#f2777b' }),
  look({ style: 'bald', hair: HAIR.gray, facial: 'mustache', shirt: '#94181f', elder: true, skin: SKIN.tan }),
  look({ style: 'long', hair: HAIR.blond, shirt: '#d9601a', backdrop: '#8be8df', skin: SKIN.light }),
  look({
    style: 'cap',
    hair: HAIR.white,
    facial: 'beard',
    shirt: '#163a8a',
    elder: true,
    backdrop: '#8be8df',
  }),
  look({
    style: 'bald',
    hair: HAIR.black,
    facial: 'mustache',
    shirt: '#ecebe7',
    elder: true,
    skin: SKIN.tan,
    backdrop: '#ffad6b',
  }),
  look({ style: 'curly', hair: HAIR.auburn, shirt: '#1b9150', backdrop: '#ffe38f', skin: SKIN.light }),
  look({ style: 'short', hair: HAIR.gray, glasses: true, shirt: '#ffffff', backdrop: '#8be8df' }),
  look({
    style: 'short',
    hair: HAIR.gray,
    facial: 'beard',
    shirt: '#1b9150',
    elder: true,
    backdrop: '#6fd69a',
  }),
  look({ style: 'long', hair: HAIR.black, shirt: '#13807c', backdrop: '#ffe38f', skin: SKIN.tan }),
  look({ style: 'bun', hair: HAIR.chestnut, shirt: '#f2777b', backdrop: '#ffe38f' }),
  look({
    style: 'short',
    hair: HAIR.white,
    facial: 'mustache',
    glasses: true,
    shirt: '#94181f',
    elder: true,
    skin: SKIN.light,
  }),
  look({ style: 'ponytail', hair: HAIR.black, shirt: '#6b98f2', backdrop: '#f2777b', skin: SKIN.deep }),
  look({
    style: 'short',
    hair: HAIR.brown,
    facial: 'beard',
    shirt: '#2457c5',
    backdrop: '#ffad6b',
    skin: SKIN.deep,
  }),
  look({ style: 'bun', hair: HAIR.black, glasses: true, shirt: '#20263a', backdrop: '#8be8df' }),
  look({
    style: 'cap',
    hair: HAIR.brown,
    facial: 'mustache',
    shirt: '#ffffff',
    backdrop: '#f2777b',
    skin: SKIN.tan,
  }),
  look({ style: 'curly', hair: HAIR.black, shirt: '#f5b82e', backdrop: '#6b98f2', skin: SKIN.deep }),
  // Guests from abroad (houses 21-25).
  look({
    style: 'sunhat',
    hair: HAIR.blond,
    glasses: true,
    shirt: '#8be8df',
    backdrop: '#ffad6b',
    elder: true,
    skin: SKIN.fair,
    accessory: 'freckles',
  }),
  look({ style: 'topknot', hair: HAIR.black, facial: 'stubble', shirt: '#20263a', backdrop: '#8be8df' }),
  look({
    style: 'braids',
    hair: HAIR.black,
    shirt: '#d9601a',
    backdrop: '#ffe38f',
    skin: SKIN.rich,
    accessory: 'hoops',
  }),
  look({
    style: 'wavy',
    hair: HAIR.black,
    shirt: '#1fb5b0',
    backdrop: '#f2777b',
    skin: SKIN.tan,
    accessory: 'flower',
  }),
  look({
    style: 'short',
    hair: HAIR.black,
    facial: 'beard',
    shirt: '#f5b82e',
    backdrop: '#6b98f2',
    skin: SKIN.deep,
    accessory: 'headphones',
  }),
];

export const customerOf = (house: number): CustomerLook =>
  CUSTOMERS[Math.max(0, Math.min(CUSTOMERS.length - 1, house))];

/** Expression that fits a results card. */
export const expressionForStars = (stars: 1 | 2 | 3): Expression =>
  stars === 3 ? 'delighted' : stars === 2 ? 'happy' : 'wink';
