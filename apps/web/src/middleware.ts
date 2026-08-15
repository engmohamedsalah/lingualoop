import { NextRequest, NextResponse } from "next/server";
import { COOKIE_NAME } from "@/lib/session-token";

export function middleware(req: NextRequest) {
  const token = req.cookies.get(COOKIE_NAME)?.value;
  const valid = token ? /^[a-f0-9]{64}$/.test(token) : false;
  const { pathname } = req.nextUrl;
  const isProtected = pathname.startsWith("/app") || pathname.startsWith("/teach") || pathname.startsWith("/admin");

  if (isProtected && !valid) {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/app/:path*", "/teach/:path*", "/admin/:path*", "/login", "/register"],
};
