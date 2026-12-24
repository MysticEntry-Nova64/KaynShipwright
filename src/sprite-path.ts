export function validSpritePath(spriteName: unknown) {
  return !(
    typeof spriteName !== 'string' ||
    !/^graphics\/.+\.png$/i.test(spriteName) ||
    spriteName.length > 220 ||
    spriteName
      .split('/')
      .some(
        (part: string) =>
          !part ||
          part === '.' ||
          part === '..' ||
          /[<>:"\\|?*]/.test(part) ||
          /[. ]$/.test(part) ||
          /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part),
      )
  );
}
