export const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export type Bookmark = {
  id: string;
  user_id?: string;
  url: string;
  title: string | null;
  summary: string | null;
  tags: string[] | null;
  collection: string | null;
  created_at: string;
  similarity?: number;
};
