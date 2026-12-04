import { supabase } from './supabase.js';

// Make a file name safe for storage paths: keep letters, numbers, dot and dash.
export function safeName(name) {
  return name.toLowerCase().replace(/[^a-z0-9.\-]+/g, '-').replace(/-+/g, '-').slice(0, 120);
}

// Upload to a private bucket. Returns the storage path to save in the database.
export async function uploadFile(bucket, folder, file) {
  const path = `${folder}/${Date.now()}-${safeName(file.name)}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file, { upsert: false });
  if (error) throw error;
  return path;
}

// Short-lived link (10 minutes) for opening a private file.
export async function openFile(bucket, path) {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 600);
  if (error) throw error;
  window.open(data.signedUrl, '_blank', 'noopener');
}

// Guess a material kind from its file type.
export function kindFromFile(file) {
  const t = file.type;
  if (t === 'application/pdf') return 'pdf';
  if (t.startsWith('video/')) return 'video';
  if (t.startsWith('audio/')) return 'audio';
  if (t.startsWith('image/')) return 'image';
  return 'document';
}
