// Browser checks mirror the catalogue rules; storage RLS remains authoritative.
export const isApproved = title => !!title && title.is_published === true &&
  title.moderation_status === "approved" && !title.archived_at;

export function releasedAt(title, now = Date.now()) {
  if (!isApproved(title)) return false;
  if (!title.release_date) return true;
  const date = Date.parse(title.release_date);
  return Number.isFinite(date) && date <= now;
}

export function isReleased(title, catalogue, now = Date.now()) {
  if (!releasedAt(title, now)) return false;
  const parentType = title.content_type === "episode" ? "series" :
    title.content_type === "movie_part" ? "movie" : null;
  if (!parentType) return true;
  const parent = catalogue.find(item => item.id === title.parent_content_id);
  return parent?.content_type === parentType && releasedAt(parent, now);
}

export function canStream(title, catalogue, now = Date.now()) {
  return isReleased(title, catalogue, now) && title.content_type !== "series" &&
    typeof title.video_path === "string" && title.video_path.trim().length > 0;
}

export function progressKey(userId, titleId, kind = "progress") {
  return "oaflix-web-" + kind + "-" + userId + "-" + titleId;
}
