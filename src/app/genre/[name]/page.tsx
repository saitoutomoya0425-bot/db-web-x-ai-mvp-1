import { EntityWorkPage, entityWorkMetadata } from "@/components/entity-work-page";
import type { EntitySearchParams } from "@/lib/queries/entity-page-navigation";

type Props = { params: Promise<{ name: string }>; searchParams: Promise<EntitySearchParams> };

export async function generateMetadata({ params, searchParams }: Props) {
  return entityWorkMetadata("genre", (await params).name, await searchParams);
}

export default async function Page({ params, searchParams }: Props) {
  return <EntityWorkPage type="genre" rawName={(await params).name} input={await searchParams} />;
}
