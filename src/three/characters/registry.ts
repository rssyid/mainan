import type { CharacterCategory, CharacterDefinition } from '../../types/character';
import { KARTUN_CHARACTERS } from './kartun';
import { SANRIO_CHARACTERS } from './sanrio';
import { DINOSAURUS_CHARACTERS } from './dinosaurus';
import { HEWAN_MAMALIA_CHARACTERS } from './hewanMamalia';
import { HEWAN_BURUNG_CHARACTERS } from './hewanBurung';

/**
 * Complete 22-character registry grouped cleanly by category:
 * - Kartun: 6
 * - Sanrio: 3
 * - Dinosaurus: 4
 * - Hewan: 9 (5 mammals + 2 mammals & 2 birds)
 */
export const HEWAN_CHARACTERS: CharacterDefinition[] = [
  ...HEWAN_MAMALIA_CHARACTERS,
  ...HEWAN_BURUNG_CHARACTERS,
];

export const CHARACTER_REGISTRY: CharacterDefinition[] = [
  ...KARTUN_CHARACTERS,
  ...SANRIO_CHARACTERS,
  ...DINOSAURUS_CHARACTERS,
  ...HEWAN_CHARACTERS,
];

export const CHARACTERS_BY_CATEGORY: Record<CharacterCategory, CharacterDefinition[]> = {
  kartun: KARTUN_CHARACTERS,
  sanrio: SANRIO_CHARACTERS,
  dinosaurus: DINOSAURUS_CHARACTERS,
  hewan: HEWAN_CHARACTERS,
};

export function getCharacterById(id: string): CharacterDefinition | undefined {
  return CHARACTER_REGISTRY.find((c) => c.id === id);
}

export function getCharactersForFilter(
  filter: 'semua' | CharacterCategory,
): CharacterDefinition[] {
  if (filter === 'semua') return CHARACTER_REGISTRY;
  return CHARACTERS_BY_CATEGORY[filter] ?? [];
}
