export function shouldShowInstallHint(i: { standalone: boolean; dismissed: boolean; isMobile: boolean }): boolean {
  return i.isMobile && !i.standalone && !i.dismissed;
}
