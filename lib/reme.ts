export function remeAnswer(value: number): number {
  if (!Number.isInteger(value) || value < 0 || value > 36) {
    throw new RangeError("Angka Reme harus berada di antara 0 dan 36.");
  }

  const digitSum = String(value)
    .split("")
    .reduce((total, digit) => total + Number(digit), 0);

  return digitSum % 10;
}

export function makeRemeQuestion(): number {
  const range = 37;
  const ceiling = Math.floor(0x100000000 / range) * range;
  const value = new Uint32Array(1);

  do {
    crypto.getRandomValues(value);
  } while (value[0] >= ceiling);

  return value[0] % range;
}
