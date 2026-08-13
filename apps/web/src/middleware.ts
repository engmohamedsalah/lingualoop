import { NextRequest, NextResponse } from "next/server";
import { COOKIE_NAME, verifyToken } from "@/lib/session-token";

export async function middleware(req: NextRequest) {
  const token = req.cookies.get(COOKIE_NAME)?.value;
  const valid = token ? await verifyToken(token) : null;
  const { pathname } = req.nextUrl;
  const isProtected = pathname.startsWith("/app") || pathname.startsWith("/teach") || pathname.startsWith("/admin");
  const isAuthPage = pathname === "/login" || pathname === "/register";

  if (isProtected && !valid) {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  if (isAuthPage && valid) {
    return NextResponse.redirect(new URL("/", req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/app/:path*", "/teach/:path*", "/admin/:path*", "/login", "/register"],
};
