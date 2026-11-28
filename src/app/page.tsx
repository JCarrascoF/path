import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { HOME_APP_COOKIE_NAME, HOME_APP_PATHS, isHomeApp } from "@/lib/homeApp";

export default async function Home() {
  const cookieStore = await cookies();
  const pref = cookieStore.get(HOME_APP_COOKIE_NAME)?.value;
  const target = isHomeApp(pref) ? HOME_APP_PATHS[pref] : "/haze";
  redirect(target);
}
