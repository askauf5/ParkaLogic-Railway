import { NextRequest, NextResponse } from "next/server";
import { listLinkGroups, linkGarages, unlinkGarage, checkLinkEligibility } from "@/lib/parkalogic/garageLinks";
import { getDb } from "@/lib/parkalogic/db";

export async function GET() {
  return NextResponse.json(listLinkGroups());
}

export async function POST(req: NextRequest) {
  const { primaryId, secondaryId } = await req.json();
  try {
    linkGarages(primaryId, secondaryId);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  const secondaryId = req.nextUrl.searchParams.get("secondaryId")!;
  unlinkGarage(secondaryId);
  return NextResponse.json({ ok: true });
}
