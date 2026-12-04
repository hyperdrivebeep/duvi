export const MAX_LECTURE_SECONDS=604800;
export function validKey(key){return /^(?:[1-9]|1[0-9]|2[0-6]|yt_[A-Za-z0-9_-]{11})$/.test(String(key));}
