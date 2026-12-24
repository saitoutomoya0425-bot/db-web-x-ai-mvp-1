import { CategoryDirectoryPage, categoryDirectoryMetadata } from "@/components/category-directory-page";
import type { DirectoryInput } from "@/lib/queries/category-directory";
type Props = { searchParams: Promise<DirectoryInput> };
export async function generateMetadata({ searchParams }: Props) {
  return categoryDirectoryMetadata("genre", await searchParams);
}
export default async function GenresPage({ searchParams }: Props) {
  return <CategoryDirectoryPage kind="genre" input={await searchParams} />;
}
