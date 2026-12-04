import { supabase } from './supabase.js';

// Admission form settings live in the settings table under key "admission".
// The admin edits them in Admissions → Form settings; the public form reads them.
export const ADMISSION_DEFAULTS = {
  open: true,
  title: 'Online Admission Form',
  intro: 'Fields marked * are required.',
  deadline: '',
  courses: ['Mathematics', 'English and Grammar', 'Science'],
  class_levels: ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'],
};

export async function loadAdmission() {
  const { data } = await supabase.from('settings').select('value').eq('key', 'admission').maybeSingle();
  return { ...ADMISSION_DEFAULTS, ...(data?.value || {}) };
}

export async function saveAdmission(value) {
  return supabase.from('settings').upsert({ key: 'admission', value, updated_at: new Date().toISOString() });
}
