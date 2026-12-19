import type { Connection } from "mongoose";

const PROJECTED_COUNT = 100_000_000;
const BYTES_PER_GIB = 1024 ** 3;

interface CollectionStats {
  count: number;
  size: number;
  avgObjSize: number;
  storageSize: number;
  totalIndexSize: number;
  indexSizes: Record<string, number>;
}

export async function readCollectionStats(connection: Connection, collectionName: string): Promise<CollectionStats> {
  const stats = (await connection.db?.command({ collStats: collectionName })) as CollectionStats | undefined;
  if (stats === undefined) {
    throw new Error("The connection has no database");
  }
  return stats;
}

function projectedGib(bytesPerDocument: number): string {
  return ((bytesPerDocument * PROJECTED_COUNT) / BYTES_PER_GIB).toFixed(1);
}

function describeSize(label: string, bytes: number, count: number): string {
  const perDocument = bytes / count;
  return `${label}: ${String(bytes)} bytes, ${perDocument.toFixed(1)} per document, ${projectedGib(perDocument)} GiB at 100M`;
}

export function describeSizes(stats: CollectionStats): string[] {
  const indexLines = Object.entries(stats.indexSizes).map(([name, bytes]) => describeSize(`  ${name}`, bytes, stats.count));
  return [
    `documents: ${String(stats.count)}`,
    describeSize("data size", stats.size, stats.count),
    `storage size: ${String(stats.storageSize)} bytes`,
    "index sizes:",
    ...indexLines,
    describeSize("total index size", stats.totalIndexSize, stats.count),
  ];
}
