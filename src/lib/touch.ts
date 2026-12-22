// True on mouse/trackpad devices; false on phones and tablets where hover doesn't exist.
export function canHover(matchMedia: (q: string) => { matches: boolean }): boolean {
  return matchMedia('(hover: hover) and (pointer: fine)').matches;
}
