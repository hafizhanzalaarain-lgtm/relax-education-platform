import { supabase } from './supabase.js';

// Public pages are built from blocks. Blocks are saved in settings key "page_blocks", one list per page.
export const PAGE_LABELS = { home: 'Home (bottom section)', about: 'About', contact: 'Contact' };

export const BLOCK_TYPES = {
  heading: 'Heading',
  text: 'Text',
  image: 'Image',
  video: 'YouTube video',
  button: 'Button',
  spacer: 'Spacer',
};

export const DEFAULT_BLOCKS = {
  home: [],
  about: [
    { id: 'a1', type: 'heading', text: 'About Let\'s English', level: 1 },
    { id: 'a2', type: 'text', text: 'Relax International Online Academy teaches English and school subjects through live classes with experienced teachers, with assignments, tests and certificates in one place.' },
  ],
  contact: [
    { id: 'c1', type: 'heading', text: 'Contact us', level: 1 },
    { id: 'c2', type: 'text', text: 'Send us a message with the form below. Our team will reply as soon as possible.' },
  ],
};

export function newBlock(type) {
  const id = `${type}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  switch (type) {
    case 'heading': return { id, type, text: 'New heading', level: 2 };
    case 'text': return { id, type, text: 'Write your text here.' };
    case 'image': return { id, type, url: '', alt: '' };
    case 'video': return { id, type, url: '' };
    case 'button': return { id, type, label: 'Click here', href: '/admission' };
    case 'spacer': return { id, type, height: 40 };
    default: return { id, type };
  }
}

// Accepts full YouTube links (watch, youtu.be, shorts, embed) and returns the 11-character id.
export function youtubeId(url = '') {
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : '';
}

export async function loadPageBlocks() {
  const { data } = await supabase.from('settings').select('value').eq('key', 'page_blocks').maybeSingle();
  const saved = data?.value ?? {};
  return {
    home: saved.home ?? DEFAULT_BLOCKS.home,
    about: saved.about ?? DEFAULT_BLOCKS.about,
    contact: saved.contact ?? DEFAULT_BLOCKS.contact,
  };
}

export async function savePageBlocks(value) {
  const { error } = await supabase.from('settings').upsert({ key: 'page_blocks', value, updated_at: new Date().toISOString() });
  return error;
}
