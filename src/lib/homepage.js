import { supabase } from './supabase.js';

// Homepage text lives in the settings table under the key "homepage".
// These defaults are used until the Super Admin saves changes.
export const HOMEPAGE_DEFAULTS = {
  badge: 'Admissions open · Class 6 to 10',
  title: 'Learn live with expert teachers, from anywhere.',
  lead: 'Join live classes with voice, video, whiteboard and screen sharing. Submit assignments and take timed tests online, all in one academy.',
  primaryText: 'Apply for Admission',
  secondaryText: 'Browse Courses',
  stats: [
    { value: '250+', label: 'Active students' },
    { value: '12', label: 'Expert teachers' },
    { value: '98%', label: 'Parent satisfaction' },
  ],
  steps: [
    { title: 'Apply online', text: 'Fill the admission form, upload documents, and get confirmation.' },
    { title: 'Join live classes', text: 'Attend sessions with your teacher and classmates, with whiteboard and screen sharing.' },
    { title: 'Learn and test', text: 'Submit assignments and take timed quizzes with audio or video questions.' },
  ],
};

export async function loadHomepage() {
  const { data } = await supabase.from('settings').select('value').eq('key', 'homepage').maybeSingle();
  return { ...HOMEPAGE_DEFAULTS, ...(data?.value ?? {}) };
}
