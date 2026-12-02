import { NextRequest, NextResponse } from "next/server";
import { executeJupiterOrder } from "@/lib/jupiter";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      signedTransaction?: string;
      requestId?: string;
    };

    if (!body.signedTransaction || !body.requestId) {
      return NextResponse.json(
        { error: "signedTransaction and requestId are required" },
        { status: 400 }
      );
    }

    const result = await executeJupiterOrder({
      signedTransaction: body.signedTransaction,
      requestId: body.requestId,
    });

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Execution failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
