export function parseCommaSeparated(value: string) {
  return value.split(',').map((entry) => entry.trim())
}
