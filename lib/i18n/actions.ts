"use server";

import { cookies } from "next/headers";

import { LOCALE_COOKIE, toLocale } from "./config";

/** Remembers the language on this device. Setting a cookie re-renders the current page. */
export async function setLocaleAction(locale: string) {
  (await cookies()).set(LOCALE_COOKIE, toLocale(locale), {
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 365 * 24 * 60 * 60,
  });
}
