export type Service = { name: string; url: string; description: string; group: string; aliases: string[] }
export const services: Service[]
export const reportInfo: Map<string, [string, string]>
export function searchServices(query: string): Service[]
export function findService(name: string): Service | undefined
export function serviceIntent(text: string): { op: string; name: string } | null
export function normalizeService(text: string): string
export const reportKeys: string[]
