import { pageMetadata } from "@/lib/metadata";
import { modelHref } from "@/lib/utils";
import ModelDetailPageClient from "./page-client";
import { fetchModels, models } from "@/app/data/models";

export async function generateStaticParams(): Promise<Array<{ modelId: string[] }>> {
  try {
    await fetchModels();
    const params = models
      .map((model) => model.id)
      .filter((id) => typeof id === "string" && id.length > 0)
      .map((id) => ({ modelId: id.split("/").filter(Boolean) }));
    return params.length > 0 ? params : [{ modelId: ["unavailable"] }];
  } catch {
    return [{ modelId: ["unavailable"] }];
  }
}

export async function generateMetadata({ params }: { params: Promise<{ modelId: string[] }> }) {
  const { modelId } = await params;
  const title = modelId.join("/");
  const url = modelHref(title);
  const description = `Compare providers and prices for ${title} on Routstr.`;
  return pageMetadata(url, title, description);
}

export default function ModelDetailPage() {
  return <ModelDetailPageClient />;
}
