import { NextRequest, NextResponse } from "next/server";
import { checkLinkEligibility } from "@/lib/parkalogic/garageLinks";

export async function GET(req: NextRequest) {
  const primaryId = req.nextUrl.searchParams.get("primaryId")!;
  const secondaryId = req.nextUrl.searchParams.get("secondaryId")!;
  return NextResponse.json(checkLinkEligibility(primaryId, secondaryId));
}
