import { NextResponse } from "next/server";
import { SOLANA_ACTIONS_HEADERS } from "@/lib/actions-cors";

export async function OPTIONS() {
  return new NextResponse(null, { status: 200, headers: SOLANA_ACTIONS_HEADERS });
}

export async function GET() {
  return NextResponse.json(
    {
      rules: [
        {
          pathPattern: "/*",
          apiPath: "/api/actions/clear",
        },
        {
          pathPattern: "/api/actions/**",
          apiPath: "/api/actions/**",
        },
      ],
    },
    { status: 200, headers: SOLANA_ACTIONS_HEADERS }
  );
}
