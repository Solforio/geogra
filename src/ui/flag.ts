/** Flag SVGs are copied to public/flags/{id}.svg by the data pipeline; BASE_URL honours the Pages base path. */
export function flagUrl(id: string): string {
  return `${import.meta.env.BASE_URL}flags/${id}.svg`;
}
