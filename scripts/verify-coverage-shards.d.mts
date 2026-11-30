export const SHARD_COUNT: 4;
export interface CoverageReceipt {
  type: "arcadeCoverageShard";
  version: "1.0.0";
  source: string;
  runId: string;
  attempt: string;
  index: number;
  count: 4;
  reportSha256: string;
}
export function sealShard(directory: string, identity: unknown, index: unknown): CoverageReceipt;
export function assembleShards(incoming: string, output: string, identity: unknown): number;
export function verifyTestInventory(discovery: unknown, report: unknown, root?: string): { files: number; tests: number };
export function main(argv?: readonly string[], root?: string): unknown;
