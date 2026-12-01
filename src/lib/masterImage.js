// Bump this when a master product photo changes so browsers fetch the new file.
export const MASTER_IMAGE_REV = "4";

export function masterImageUrl(file, width) {
  const name = width ? `${file}-${width}.webp` : `${file}.png`;
  return `/images/master/${name}?v=${MASTER_IMAGE_REV}`;
}
