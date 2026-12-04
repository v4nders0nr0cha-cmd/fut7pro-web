import PublicSWRSeed from "@/components/public/PublicSWRSeed";
import { publicPageSeed } from "@/lib/seo/public-page-seed";
import Page from "@/app/(public)/estatisticas/melhores-por-posicao/atacantes/page";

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
    `/estatisticas/melhores-por-posicao/atacantes`,
    await searchParams
  );
  return (
    <PublicSWRSeed fallback={fallback}>
      <Page />
    </PublicSWRSeed>
  );
}
