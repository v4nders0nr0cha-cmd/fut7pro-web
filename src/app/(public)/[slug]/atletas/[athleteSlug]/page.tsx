import PublicSWRSeed from "@/components/public/PublicSWRSeed";
import { publicPageSeed } from "@/lib/seo/public-page-seed";
import AthleteProfileClient from "./AthleteProfileClient";

export default async function AthletePage({
  params,
}: {
  params: Promise<{ slug: string; athleteSlug: string }>;
}) {
  const { slug, athleteSlug } = await params;
  const fallback = await publicPageSeed(slug, `/atletas/${encodeURIComponent(athleteSlug)}`);
  return (
    <PublicSWRSeed fallback={fallback}>
      <AthleteProfileClient />
    </PublicSWRSeed>
  );
}
