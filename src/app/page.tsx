import { cookies } from "next/headers";
import { HOME_APP_COOKIE_NAME, isHomeApp } from "@/lib/homeApp";
import HazeLayout from "./haze/layout";
import HazeOverviewPage from "./haze/page";
import GroundPage from "./ground/page";
import SummitPage from "./summit/page";

export default async function Home() {
  const cookieStore = await cookies();
  const pref = cookieStore.get(HOME_APP_COOKIE_NAME)?.value;
  const homeApp = isHomeApp(pref) ? pref : "haze";

  if (homeApp === "ground") {
    return <GroundPage />;
  }
  if (homeApp === "summit") {
    return <SummitPage />;
  }
  return (
    <HazeLayout>
      <HazeOverviewPage />
    </HazeLayout>
  );
}
