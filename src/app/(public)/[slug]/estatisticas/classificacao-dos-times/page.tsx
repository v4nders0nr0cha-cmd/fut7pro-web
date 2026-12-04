import PublicSWRSeed from "@/components/public/PublicSWRSeed";
import { publicPageSeed } from "@/lib/seo/public-page-seed";
import Page from "@/app/(public)/estatisticas/classificacao-dos-times/page";

export default async function PublicPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; athleteSlug?: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug, athleteSlug } = await params;
  const fallback = await publicPageSeed(
    slug,
    `/estatisticas/classificacao-dos-times`,
    await searchParams
  );
  return (
    <PublicSWRSeed fallback={fallback}>
      <Page />
    </PublicSWRSeed>
  );
}
