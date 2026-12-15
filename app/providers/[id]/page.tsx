import { pageMetadata } from "@/lib/metadata";
import ProviderPageClient from "./page-client";
import { fetchModels, providers } from "@/app/data/models";

export async function generateStaticParams(): Promise<Array<{ id: string }>> {
  try {
    await fetchModels();
    const params = providers
      .map((provider) => provider.id)
      .filter((id) => typeof id === "string" && id.length > 0)
      .map((id) => ({ id }));
    return params.length > 0 ? params : [{ id: "unavailable" }];
  } catch {
    return [{ id: "unavailable" }];
  }
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = `/providers/${encodeURIComponent(id)}`;
  const title = `Provider ${id}`;
  const description = `Explore models, prices and reviews for ${id} on Routstr.`;
  return pageMetadata(url, title, description);
}

export default function ProviderPage() {
  return <ProviderPageClient />;
}
