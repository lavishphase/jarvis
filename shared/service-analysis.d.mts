export type Analysis = {
  count: number
  stats: Record<string, string>
  metric: string
  ranked: { title: string; value: string }[]
  tip: string
}
export const samples: Record<string, string>
export function analyse(mode: string, source: string, chosen?: string): Analysis
export function readTable(source: string): { headers: string[]; records: string[][] }
export function codEstimate(fields: number[]): { expected: number; breakEven: number }
