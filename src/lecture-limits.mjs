export const MAX_LECTURE_SECONDS=604800;
// A full backup holds at most 526 lectures (26 MIT + a 500-video playlist) with their captions and saved translations.
// Measured on a real library: about 40-105KB of captions and 119KB of translation per lecture, so a full library is
// roughly 85-120MB of compact JSON. 128MB keeps that in one file, far below V8's string limit (about 512MB).
export const MAX_BACKUP_BYTES=128*1024*1024;
export function validKey(key){return /^(?:[1-9]|1[0-9]|2[0-6]|yt_[A-Za-z0-9_-]{11})$/.test(String(key));}
