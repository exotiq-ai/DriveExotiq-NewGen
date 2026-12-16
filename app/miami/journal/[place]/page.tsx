import { notFound } from "next/navigation";
import { Story } from "@/components/miami/Journal";
import { RentalSchema } from "@/components/miami/RentalDiscovery";
import { publicMetadata, storyGraph, storyPage } from "@/lib/miami/discovery";
import { stories } from "@/lib/miami/stories";

type Props = { params: Promise<{ place: string }> };
async function findStory({ params }: Props) {
  const { place } = await params;
  const story = stories.find((s) => s.slug === place);
  if (!story) notFound();
  return story;
}

export async function generateMetadata(props: Props) {
  return publicMetadata(storyPage(await findStory(props)), "article");
}

export default async function StoryPage(props: Props) {
  const story = await findStory(props);
  return (
    <>
      <RentalSchema data={storyGraph(story)} />
      <Story story={story} />
    </>
  );
}
