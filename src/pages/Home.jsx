import { Link } from 'react-router-dom';

export default function Home() {
  return (
    <>
      <section className="hero">
        <div className="container hero-inner">
          <p className="eyebrow">Live classes · Assignments · Tests</p>
          <h1>Learn live, from the best teachers, from anywhere.</h1>
          <p className="lead">
            Join live classes, submit assignments and take online tests. Everything for your learning is in one place.
          </p>
          <div className="hero-actions">
            <Link className="btn btn-accent" to="/admission">Apply for admission</Link>
            <Link className="btn btn-outline-light" to="/courses">Explore courses</Link>
          </div>
        </div>
      </section>
      <section className="container section">
        <h2>How it works</h2>
        <div className="grid-3">
          <div className="card"><h3>1. Apply online</h3><p>Fill the admission form and wait for approval.</p></div>
          <div className="card"><h3>2. Join live classes</h3><p>Attend sessions with your teacher and classmates.</p></div>
          <div className="card"><h3>3. Learn and test</h3><p>Submit assignments and take timed quizzes with audio or video.</p></div>
        </div>
      </section>
    </>
  );
}
