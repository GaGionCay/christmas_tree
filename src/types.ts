export type Lang = 'en' | 'vi';
/** A built-in type ('memory', 'wish', 'invite') or the id of one of the tree's own card types. */
export type Category = string;
export interface CardType { id: string; name: string; color: string; icon: string }
/** Colours picked by hand; each one replaces the matching preset. */
export interface TreeColors { foliage?: string; lights?: string; ornaments?: string }
export type Shape = 'ornament' | 'gift' | 'star' | 'envelope' | 'polaroid';
export type TreeStyle = 'pine' | 'frosted' | 'wood' | 'slim' | 'tiered';
export type Palette = 'classic' | 'champagne' | 'pastel' | 'frost' | 'amber' | 'rose';
export type LightColor = 'warm' | 'multi' | 'ice' | 'rose' | 'amber' | 'tealrose';
export type Topper = 'star' | 'heart' | 'snowflake' | 'angel' | 'bow' | 'moon' | 'bell';
export type Decor = 'baubles' | 'ribbons' | 'gifts' | 'snowflakes';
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
  /** At most one per card: a recorded note, an uploaded file or a link. */
  audio?: string;
  /** Length of `audio` in seconds, measured while recording. */
  durationSec?: number;
  /** The sender's voice note was too large for the link this card came in. */
  audioOmitted?: boolean;
  pos: TreePos;
  invite?: InviteDetails;
  /** A starter card from a template that has not been edited yet. */
  placeholder?: boolean;
  /** Bilingual text of sample cards; dropped as soon as the card is edited. */
  alt?: Record<Lang, { title: string; message: string }>;
}

export interface Tree {
  version: 2;
  id: string;
  title: string;
  forName: string;
  fromName: string;
  style: TreeStyle;
  palette: Palette;
  lights: LightColor;
  topper: Topper;
  decor: Decor[];
  editMode: EditMode;
  colors?: TreeColors;
  cardTypes: CardType[];
  finaleMessage: string;
  /** A short greeting from the sender, shown when their link is opened. */
  note?: string;
  cards: Card[];
}

export interface Rsvp { status: 'accepted' | 'declined'; slot?: string; at: string }

export interface Progress {
  opened: string[];
  rsvp: Record<string, Rsvp>;
}
