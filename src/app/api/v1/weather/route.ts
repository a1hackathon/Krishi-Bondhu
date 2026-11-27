import { connection } from "next/server";
import { getCurrentUser } from "@/server/auth/service";
import { getAccountProfile } from "@/server/profile";
import { getFarmerWeather } from "@/server/farmer/weather";

export async function GET() {
  await connection();
  const user = await getCurrentUser();
  if (!user || user.role !== "FARMER") {
    return Response.json(null, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const profile = await getAccountProfile(user.id);
    const weather = await getFarmerWeather(profile?.location?.districtName ?? null);
    return Response.json(weather, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json(null, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
