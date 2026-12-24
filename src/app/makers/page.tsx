import { CategoryDirectoryPage, categoryDirectoryMetadata } from "@/components/category-directory-page";
import type { DirectoryInput } from "@/lib/queries/category-directory";
type Props = { searchParams: Promise<DirectoryInput> };
export async function generateMetadata({ searchParams }: Props) {
  return categoryDirectoryMetadata("maker", await searchParams);
}
export default async function MakersPage({ searchParams }: Props) {
  return <CategoryDirectoryPage kind="maker" input={await searchParams} />;
}
