import { NextRequest, NextResponse } from "next/server";
import { listHotels, getEligibleUnmappedAccounts, provisionHotel } from "@/lib/parkalogic/reports/hotelInvoices";

export async function GET(req: NextRequest) {
  const garageId = req.nextUrl.searchParams.get("garageId")!;
  const start = req.nextUrl.searchParams.get("start");
  const end = req.nextUrl.searchParams.get("end");
  const hotels = listHotels(garageId);
  const unmapped = start && end ? getEligibleUnmappedAccounts(garageId, start, end) : [];
  return NextResponse.json({ hotels, unmapped });
}

export async function POST(req: NextRequest) {
  const { garageId, accountNumber, hotelName } = await req.json();
  const id = provisionHotel(garageId, accountNumber, hotelName);
  return NextResponse.json({ id });
}
