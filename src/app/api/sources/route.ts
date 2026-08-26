import { NextResponse } from "next/server";
import { listSources, sourcesForIncrementalSync } from "@/lib/parkalogic/transactions/sources/registry";

export async function GET() {
  return NextResponse.json({ all: listSources(), autoSync: sourcesForIncrementalSync() });
}
