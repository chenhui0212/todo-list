export function splitDescription(value: string) {
  return value.split(/\r\n|[\r\n\u2028\u2029]/);
}
