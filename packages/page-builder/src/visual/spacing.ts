const dimension = /^(?:0|\d{1,4}(?:\.\d{1,2})?(?:px|rem|%|vh|vw))$/;

export function validSpacing(value: string, allowAuto = false) {
  const parts = value.trim().split(/\s+/);
  return parts.length <= 4 && parts.every((part) => dimension.test(part) || (allowAuto && part === 'auto'));
}

export function spacingSides(value = '0'): [string, string, string, string] {
  const [top = '0', right = top, bottom = top, left = right] = value.trim().split(/\s+/);
  return [top, right, bottom, left];
}

export function dimensionValue(value: string) {
  const trimmed = value.trim();
  return /^\d+(?:\.\d+)?$/.test(trimmed) ? `${trimmed}px` : trimmed;
}
