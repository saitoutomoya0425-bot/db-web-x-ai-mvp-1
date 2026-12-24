import { EntityWorkPage, entityWorkMetadata } from "@/components/entity-work-page";
import type { EntitySearchParams } from "@/lib/queries/entity-page-navigation";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<EntitySearchParams> };

export async function generateMetadata({ params, searchParams }: Props) {
  return entityWorkMetadata("maker", (await params).id, await searchParams);
}

export default async function Page({ params, searchParams }: Props) {
  return <EntityWorkPage type="maker" rawName={(await params).id} input={await searchParams} />;
}
