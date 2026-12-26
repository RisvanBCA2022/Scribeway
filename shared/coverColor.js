// Finds the main colour of a cover, and turns it into colours that stay readable in every theme.
export const isColor = value => typeof value === 'string' && /^#[0-9a-f]{6}$/.test(value);
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export function toHsl(red, green, blue) {
  const [r, g, b] = [red, green, blue].map(value => value / 255);
  const high = Math.max(r, g, b), low = Math.min(r, g, b), gap = high - low, light = (high + low) / 2;
  if (!gap) return [0, 0, light];
  const hue = high === r ? ((g - b) / gap + 6) % 6 : high === g ? (b - r) / gap + 2 : (r - g) / gap + 4;
  return [hue * 60, gap / (1 - Math.abs(2 * light - 1)), light];
}
export function toHex(hue, saturation, light) {
  const spread = saturation * Math.min(light, 1 - light);
  const channel = shift => {
    const k = (shift + hue / 30) % 12;
    return Math.round(255 * (light - spread * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0');
  };
  return '#' + channel(0) + channel(8) + channel(4);
}
const parts = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
const luminance = hex => {
  const [r, g, b] = parts(hex).map(value => value / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
  return .2126 * r + .7152 * g + .0722 * b;
};
export function contrast(one, two) {
  const [high, low] = [luminance(one), luminance(two)].sort((a, b) => b - a);
  return (high + .05) / (low + .05);
}

// Takes RGBA bytes. Vivid, mid-tone pixels count most, so sky and shadow do not decide. Null means the picture is close to grey.
export function mainColor(pixels) {
  const size = 24, bins = Array.from({ length:size }, () => ({ weight:0, x:0, y:0, saturation:0 }));
  let seen = 0, total = 0;
  for (let at = 0; at + 3 < pixels.length; at += 4) {
    if (pixels[at + 3] < 128) continue;
    seen++;
    const [hue, saturation, light] = toHsl(pixels[at], pixels[at + 1], pixels[at + 2]);
    // The square root lets a large dark area, such as a night street, count beside a few bright lamps.
    const weight = saturation * Math.sqrt(1 - Math.abs(2 * light - 1));
    const bin = bins[Math.floor(hue / 360 * size) % size];
    bin.weight += weight; total += weight;
    bin.x += weight * Math.cos(hue * Math.PI / 180); bin.y += weight * Math.sin(hue * Math.PI / 180);
    bin.saturation += weight * saturation;
  }
  if (!seen || total / seen < .06) return null;
  const around = at => [-1, 0, 1].map(step => bins[(at + step + size) % size]);
  const sum = (list, key) => list.reduce((value, bin) => value + bin[key], 0);
  const best = bins.map((_, at) => around(at)).reduce((a, b) => sum(b, 'weight') > sum(a, 'weight') ? b : a);
  const hue = (Math.atan2(sum(best, 'y'), sum(best, 'x')) * 180 / Math.PI + 360) % 360;
  return toHex(hue, clamp(sum(best, 'saturation') / sum(best, 'weight'), .4, .75), .55);
}

// The lightest page in the light theme, and the lightest surface in the dark ones.
const surfaces = { light:'#e8ecf1', dark:'#3a4754' };
export function coverColors(color) {
  if (!isColor(color)) return null;
  const [hue, saturation] = toHsl(...parts(color));
  const readable = (surface, step) => {
    let light = .55;
    while (light > 0 && light < 1 && contrast(toHex(hue, saturation, light), surface) < 4.5) light += step;
    return toHex(hue, saturation, clamp(light, 0, 1));
  };
  return { '--cover-light':readable(surfaces.light, -.01), '--cover-dark':readable(surfaces.dark, .01), '--cover-shade':toHex(hue, Math.min(saturation, .35), .07) };
}
