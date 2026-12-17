export async function readValue<T>(value: T | Promise<T>): Promise<T> {
  return await value;
}

export function one(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
