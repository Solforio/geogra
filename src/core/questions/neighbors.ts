import type { Country } from '../../data/types';

/** Neighbors of `subject` that are in the pool (dependencies only when the pool includes them). */
export function poolNeighbors(subject: Country, pool: readonly Country[]): Country[] {
  return pool.filter((c) => subject.borders.includes(c.id));
}

/** Pool countries that are neither the subject nor any of its neighbors (anywhere in the dataset). */
export function poolNonNeighbors(subject: Country, pool: readonly Country[]): Country[] {
  return pool.filter((c) => c.id !== subject.id && !subject.borders.includes(c.id));
}
