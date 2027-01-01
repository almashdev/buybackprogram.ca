/** Where a lead came from, in words: "page:sam" is the person's own page, "unfinished_form" an unfinished form. */
export function sourceName(source: string | null | undefined): string {
  if (!source) return 'Not known';
  if (source.startsWith('page:')) return `Own page of ${source.slice(5)}`;
  const words = source.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
