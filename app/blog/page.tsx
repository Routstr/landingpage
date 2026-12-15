import Link from "next/link";
import { PageContainer, SiteShell } from "@/components/layout/site-shell";
import index from "@/public/blog/index.json";
import { ArrowRight } from "lucide-react";

type BlogPostMeta = {
  slug: string;
  title: string;
  description?: string;
  date?: string;
  tags?: string[];
};

export default function BlogIndexPage() {
  const posts: BlogPostMeta[] = index;

  return (
    <SiteShell>
      <section className="py-12 md:py-20">
        <PageContainer>
          <div className="text-left mb-16">
            <h1 className="text-2xl md:text-3xl font-medium text-foreground mb-4 tracking-tight">Blog</h1>
            <p className="text-base md:text-lg text-muted-foreground max-w-xl font-light leading-relaxed">
              Updates, guides, and announcements from the Routstr team.
            </p>
          </div>

          <div className="flex flex-col">
            {posts.map((post) => (
              <Link
                key={post.slug}
                href={`/blog/${post.slug}`}
                className="group border-b border-border/30 py-12 hover:bg-card/30 transition-colors px-4 -mx-4"
              >
                <div className="flex flex-col md:flex-row md:items-baseline justify-between gap-4 mb-4">
                  <h2 className="text-lg md:text-xl font-medium text-foreground group-hover:underline decoration-muted-foreground underline-offset-4">
                    {post.title}
                  </h2>
                  {post.date && (
                    <span className="text-xs text-muted-foreground shrink-0">
                      {new Date(post.date).toLocaleDateString(undefined, {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                  )}
                </div>

                {post.description && (
                  <p className="text-muted-foreground text-sm leading-relaxed mb-6 max-w-3xl">
                    {post.description}
                  </p>
                )}

                <div className="flex items-center gap-2 text-xs text-foreground font-medium">
                  Read article <ArrowRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
                </div>
              </Link>
            ))}
          </div>
        </PageContainer>
      </section>
    </SiteShell>
  );
}
