/** Canonical public URL helpers for posts. */

export interface PostLinkable {
  id: number;
  public_id?: string | null;
}

export function postKey(post: PostLinkable | number | string): string {
  if (typeof post === 'number' || typeof post === 'string') return String(post);
  return post.public_id && post.public_id.length > 0 ? post.public_id : String(post.id);
}

export function postPath(post: PostLinkable | number | string): string {
  return `/posts/${postKey(post)}`;
}

export function postEditPath(post: PostLinkable | number | string): string {
  return `/posts/${postKey(post)}/edit`;
}
