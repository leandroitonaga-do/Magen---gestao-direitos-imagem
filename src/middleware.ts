/**
 * Protege as rotas do painel: sem sessão válida -> /login.
 * Rotas públicas: /login e a futura página de assinatura (/assinar/[token]).
 */

import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

const PUBLIC_PATHS = [/^\/login$/, /^\/assinar(\/.*)?$/, /^\/marcas\//, /^\/favicon\.ico$/];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (PUBLIC_PATHS.some((re) => re.test(pathname))) {
    return NextResponse.next();
  }

  const token = request.cookies.get("gdi_session")?.value;
  const secret = process.env.AUTH_SECRET;

  if (token && secret) {
    try {
      await jwtVerify(token, new TextEncoder().encode(secret));
      return NextResponse.next();
    } catch {
      // token inválido/expirado -> segue para o redirect abaixo
    }
  }

  const loginUrl = new URL("/login", request.url);
  if (pathname !== "/") loginUrl.searchParams.set("de", pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  // Tudo, exceto assets estáticos e internals do Next.
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
