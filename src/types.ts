export type Lang = 'en' | 'vi';
/** A built-in type ('memory', 'wish', 'invite') or the id of one of the tree's own card types. */
export type Category = string;
export interface CardType { id: string; name: string; color: string; icon: string }
/** Colours picked by hand; each one replaces the matching preset. */
export interface TreeColors { foliage?: string; lights?: string; ornaments?: string }
export type Shape = 'ornament' | 'gift' | 'star' | 'envelope' | 'polaroid';
export type TreeStyle = 'pine' | 'frosted' | 'wood' | 'slim' | 'tiered';
export type Palette = 'classic' | 'champagne' | 'pastel' | 'frost' | 'amber' | 'rose';
/** The kind of tree. `style` picks the silhouette of a classic pine. */
export type Archetype = 'classic_pine' | 'mechanical_gear' | 'pastry_cake' | 'candy_spiral' | 'minimal_bonsai' | 'aurora_crystal'
  | 'snowman' | 'snow_globe' | 'gingerbread_house' | 'sakura_lantern' | 'gift_tower' | 'blossom_tet';
export type LightColor = 'warm' | 'multi' | 'ice' | 'rose' | 'amber' | 'tealrose';
export type Topper = 'star' | 'heart' | 'snowflake' | 'angel' | 'bow' | 'moon' | 'bell' | 'gear' | 'cherry' | 'crystal';
export type Decor = 'baubles' | 'ribbons' | 'gifts' | 'snowflakes';
/** A holiday other than Christmas, which is what a tree without one celebrates. */
export type Occasion = 'newyear' | 'tet';
/** What a recipient may do with a received tree. */
export type EditMode = 'view' | 'collaborative';
/** Which space a tree belongs to: one I build and send, or one I was given. */
export type Role = 'mine' | 'received';

/** h: 0 (lowest branch) → 1 (tip). a: angle around the trunk in radians, 0 faces the camera. */
export interface TreePos { h: number; a: number }

export interface InviteDetails {
  time: string;
  location: string;
  slots: string[];
}

export interface Card {
  id: string;
  category: Category;
  shape: Shape;
  title: string;
  message: string;
  from: string;
  date: string;
  image?: string;
  /** `image` is a smaller copy made for a link; this fingerprints the full-resolution original. */
  imageOf?: string;
  /** There was a photo, but it could not travel with the tree. */
  imageOmitted?: boolean;
  pos: TreePos;
  invite?: InviteDetails;
  /** A starter card from a template that has not been edited yet. */
  placeholder?: boolean;
  /** Bilingual text of sample cards; dropped as soon as the card is edited. */
  alt?: Record<Lang, { title: string; message: string }>;
}

/** What bursts out of a gift box under the tree. */
export type Surprise = 'heart' | 'star' | 'snowflake' | 'sparkle';
/** A box the builder has customised; boxes without one keep the default surprise of their place. */
export interface GiftBox {
  /** Place under the tree, 0 (left) to 5 (right). */
  slot: number;
  surprise: Surprise;
  /** A short badge or voucher, e.g. “Free hug”. */
  label?: string;
  note?: string;
  /** "#rrggbb" for the wrapping and the ribbon; without them the box takes the tree's colours. */
  color?: string;
  ribbon?: string;
}

export interface Tree {
  version: 2;
  id: string;
  title: string;
  forName: string;
  fromName: string;
  archetype: Archetype;
  style: TreeStyle;
  palette: Palette;
  lights: LightColor;
  topper: Topper;
  decor: Decor[];
  editMode: EditMode;
  /** Absent for Noel. */
  occasion?: Occasion;
  colors?: TreeColors;
  cardTypes: CardType[];
  finaleMessage: string;
  /** A short greeting from the sender, shown when their link is opened. */
  note?: string;
  /** Absent in trees made before gift boxes could be opened. */
  gifts?: GiftBox[];
  /** The places under the tree that hold a box. All six when absent. */
  giftSlots?: number[];
  /** Wrapped boxes even at Tết, where they are otherwise lì xì. */
  boxes?: 'gift';
  cards: Card[];
}

export interface Rsvp { status: 'accepted' | 'declined'; slot?: string; at: string }

export interface Progress {
  opened: string[];
  /** Slots of the gift boxes opened under this tree. */
  gifts?: number[];
  rsvp: Record<string, Rsvp>;
}
