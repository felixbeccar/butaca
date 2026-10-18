import type { Metadata } from "next";
import { SearchBox } from "./search-box";

export const metadata: Metadata = { title: "Search" };

export default function SearchPage() {
  return <SearchBox />;
}
