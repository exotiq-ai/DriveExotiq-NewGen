import { notFound } from "next/navigation";
import { Story } from "@/components/miami/Journal";
import { stories } from "@/lib/miami/stories";

type Props = { params: Promise<{ place: string }> };
async function findStory({ params }: Props) {
  const { place } = await params;
  const story = stories.find((s) => s.slug === place);
  if (!story) notFound();
  return story;
}
export async function generateMetadata(props: Props) {
  const story = await findStory(props);
  const title = story.neighborhood + " · A day in Miami";
  const url = "/miami/journal/" + story.slug;
  return {
    title,
    description: story.caption,
    alternates: { canonical: url },
    openGraph: {
      title,
      description: story.caption,
      url,
      images: ["/media/miami/" + story.image + ".webp"],
    },
  };
}
export default async function StoryPage(props: Props) {
  return <Story story={await findStory(props)} />;
}
