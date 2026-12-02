import { useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../context/AuthContext.jsx';

const emptyQuestion = { type: 'mcq', prompt: '', options: '', answer: '', marks: 1, media_url: '', media_type: 'audio' };

export default function Teacher() {
  const { session } = useAuth();
  const [courseTitle, setCourseTitle] = useState('');
  const [courseDesc, setCourseDesc] = useState('');
  const [message, setMessage] = useState('');
  const [testTitle, setTestTitle] = useState('');
  const [duration, setDuration] = useState(30);
  const [courseId, setCourseId] = useState('');
  const [question, setQuestion] = useState(emptyQuestion);

  async function createCourse(e) {
    e.preventDefault();
    const { data, error } = await supabase.from('courses')
      .insert({ title: courseTitle, description: courseDesc, teacher_id: session.user.id }).select().single();
    if (error) return setMessage(error.message);
    setCourseId(data.id);
    setMessage(`Course created. Course ID: ${data.id}`);
  }

  async function createTest(e) {
    e.preventDefault();
    const { data, error } = await supabase.from('tests')
      .insert({ course_id: courseId, title: testTitle, duration_minutes: duration, published: true }).select().single();
    if (error) return setMessage(error.message);
    setMessage(`Test created. Test ID: ${data.id}. Add questions below.`);
    window.currentTestId = data.id;
  }

  async function addQuestion(e) {
    e.preventDefault();
    const testId = window.currentTestId;
    if (!testId) return setMessage('Create a test first.');
    const options = question.type === 'mcq' ? question.options.split('|').map((s) => s.trim()) : null;
    const { error } = await supabase.from('questions').insert({
      test_id: testId,
      type: question.type,
      prompt: question.prompt,
      options,
      answer: question.answer,
      marks: Number(question.marks),
      media_url: question.media_url || null,
      media_type: question.media_url ? question.media_type : null,
    });
    setMessage(error ? error.message : 'Question added.');
    if (!error) setQuestion(emptyQuestion);
  }

  return (
    <section className="container section">
      <h2>Teacher panel</h2>
      {message && <p className="notice">{message}</p>}

      <div className="grid-2">
        <form className="card form" onSubmit={createCourse}>
          <h3>1. Create a course</h3>
          <label>Title<input value={courseTitle} onChange={(e) => setCourseTitle(e.target.value)} required /></label>
          <label>Description<textarea value={courseDesc} onChange={(e) => setCourseDesc(e.target.value)} /></label>
          <button className="btn btn-primary">Create course</button>
        </form>

        <form className="card form" onSubmit={createTest}>
          <h3>2. Create a test</h3>
          <label>Course ID<input value={courseId} onChange={(e) => setCourseId(e.target.value)} required /></label>
          <label>Test title<input value={testTitle} onChange={(e) => setTestTitle(e.target.value)} required /></label>
          <label>Duration (minutes)<input type="number" value={duration} onChange={(e) => setDuration(e.target.value)} /></label>
          <button className="btn btn-primary">Create test</button>
        </form>
      </div>

      <form className="card form" onSubmit={addQuestion}>
        <h3>3. Add a question</h3>
        <label>Type
          <select value={question.type} onChange={(e) => setQuestion({ ...question, type: e.target.value })}>
            <option value="mcq">Multiple choice</option>
            <option value="true_false">True or false</option>
            <option value="yes_no">Yes or no</option>
            <option value="short">Short question</option>
          </select>
        </label>
        <label>Question<textarea value={question.prompt} onChange={(e) => setQuestion({ ...question, prompt: e.target.value })} required /></label>
        {question.type === 'mcq' && (
          <label>Options (separate with |)<input value={question.options} onChange={(e) => setQuestion({ ...question, options: e.target.value })} placeholder="A | B | C | D" /></label>
        )}
        <label>Correct answer<input value={question.answer} onChange={(e) => setQuestion({ ...question, answer: e.target.value })} /></label>
        <label>Marks<input type="number" value={question.marks} onChange={(e) => setQuestion({ ...question, marks: e.target.value })} /></label>
        <label>Audio or video URL (optional)<input value={question.media_url} onChange={(e) => setQuestion({ ...question, media_url: e.target.value })} /></label>
        <label>Media type
          <select value={question.media_type} onChange={(e) => setQuestion({ ...question, media_type: e.target.value })}>
            <option value="audio">Audio</option><option value="video">Video</option>
          </select>
        </label>
        <button className="btn btn-primary">Add question</button>
      </form>
    </section>
  );
}
