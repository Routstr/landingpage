import type { Metadata } from "next";
import { pageMetadata } from "@/lib/metadata";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { notFound } from "next/navigation";
import posts from "@/public/blog/index.json";
import BlogPostPageClient from "./page-client";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return posts.map(({ slug }) => ({ slug }));
}

async function getPost(params: Props["params"]) {
  const { slug } = await params;
  return posts.find((post) => post.slug === slug) ?? notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { title, description, slug } = await getPost(params);
  const url = `/blog/${slug}`;
  return {
    ...pageMetadata(url, title, description, "article"),
    alternates: {
      canonical: url,
      // A post is already written as markdown, so its twin is the source file.
      types: { "text/markdown": [{ url: `/blog/${slug}.md`, title: "Markdown" }] },
    },
  };
}

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await getPost(params);
  const markdown = await readFile(path.join(process.cwd(), "public", "blog", slug + ".md"), "utf8");
  return <BlogPostPageClient markdown={markdown} />;
}
