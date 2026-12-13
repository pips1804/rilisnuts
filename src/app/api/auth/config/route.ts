import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    allowRegistration: process.env.ALLOW_REGISTRATION !== "false",
    requireInviteCode: Boolean(process.env.REGISTRATION_INVITE_CODE?.trim()),
  });
}
