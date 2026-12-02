import { Link } from 'react-router-dom';

export default function Home() {
  return (
    <>
      <section className="hero">
        <div className="container hero-inner">
          <div>
            <span className="pill live">Admissions open · Class 6 to 10</span>
            <h1>Learn live with <span>expert teachers</span>, from anywhere.</h1>
            <p className="lead">
              Join live classes with voice, video and screen sharing. Submit assignments and take timed tests online, all in one academy.
            </p>
            <div className="hero-actions">
              <Link className="btn btn-gold" to="/admission">Apply for Admission</Link>
              <Link className="btn btn-glass" to="/courses">Browse Courses</Link>
            </div>
            <div className="hero-stats">
              <div><b>250+</b><span>Active students</span></div>
              <div><b>12</b><span>Expert teachers</span></div>
              <div><b>98%</b><span>Parent satisfaction</span></div>
            </div>
          </div>

          <div className="stage" aria-hidden="true">
            <div className="stage-card c2">
              <div className="pill">Upcoming</div>
              <h3 style={{ marginTop: 12 }}>English Grammar, O-Level</h3>
              <p style={{ color: '#5e6280' }}>Mr. Usman Ali · 14:30</p>
            </div>
            <div className="stage-card c1">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="pill live"><span className="dot" /> LIVE NOW</span>
                <span style={{ fontSize: 13, color: '#5e6280' }}>24 joined</span>
              </div>
              <h3 style={{ marginTop: 16 }}>Mathematics, Class 10</h3>
              <p style={{ color: '#5e6280', margin: '6px 0 18px' }}>Ms. Ayesha Khan · Quadratic equations</p>
              <div style={{ height: 8, borderRadius: 999, background: '#e6e8f7' }}>
                <div style={{ width: '62%', height: '100%', borderRadius: 999, background: 'linear-gradient(90deg,#3b2fd6,#22d3ee)' }} />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="container section">
        <div className="section-head">
          <h2>How it works</h2>
          <p>Three simple steps to start learning with us.</p>
        </div>
        <div className="grid-3">
          <div className="card tilt">
            <span className="step-no">01</span>
            <h3>Apply online</h3>
            <p>Fill the admission form, upload documents, and get confirmation.</p>
          </div>
          <div className="card tilt">
            <span className="step-no">02</span>
            <h3>Join live classes</h3>
            <p>Attend sessions with your teacher and classmates, with whiteboard and screen sharing.</p>
          </div>
          <div className="card tilt">
            <span className="step-no">03</span>
            <h3>Learn and test</h3>
            <p>Submit assignments and take timed quizzes with audio or video questions.</p>
          </div>
        </div>
      </section>
    </>
  );
}
