/** What the pets can be given. Brands are only names, in colours of our own: no logos, no packaging. */
export type PetId = 'cat' | 'dog';
export type FoodKind = 'pate' | 'hat';

export interface Brand { name: string; color: string }
export interface Food extends Brand { kind: FoodKind }

/** What each pet likes best: eaten faster, with hearts. Change it here. */
export const FAVORITES: Record<PetId, { kind: FoodKind; brand: string }> = {
  cat: { kind: 'pate', brand: 'Royal Canin' },
  dog: { kind: 'hat', brand: 'SmartHeart' },
};
export const isFavorite = (pet: PetId, food: { kind: FoodKind; name: string }) => FAVORITES[pet].kind === food.kind && FAVORITES[pet].brand === food.name;

export const MENU: Record<PetId, { kind: FoodKind; label: string; icon: string; brands: Brand[] }[]> = {
  cat: [{
    kind: 'pate', label: 'Pate', icon: '🥫',
    brands: [{ name: 'Royal Canin', color: '#b8433f' }, { name: 'Whiskas', color: '#c4508a' }, { name: 'Me-O', color: '#d9902b' }],
  }, {
    kind: 'hat', label: 'Hạt', icon: '🥣',
    brands: [{ name: 'Catsrang', color: '#2f8f83' }, { name: "Cat's Eye", color: '#7a5bb5' }, { name: 'Whiskas', color: '#c4508a' }],
  }],
  dog: [{
    kind: 'hat', label: 'Hạt', icon: '🥣',
    brands: [{ name: 'Royal Canin', color: '#b8433f' }, { name: 'SmartHeart', color: '#2f6fb0' }, { name: 'Ganador', color: '#c97b22' }, { name: 'Zenith', color: '#4d7c3a' }],
  }],
};
