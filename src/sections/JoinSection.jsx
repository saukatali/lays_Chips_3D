import React, { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useSceneState } from '../hooks/useSceneState.js';
import { updateDiscreteState } from '../three/sceneState.js';

gsap.registerPlugin(ScrollTrigger);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const STORAGE_KEY = 'crunchlab_first_dibs_emails';

function loadSavedEmails() {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function saveEmailLocally(email) {
  if (typeof window === 'undefined') return;
  try {
    const set = loadSavedEmails();
    set.add(email);
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...set]));
  } catch {
    // Ignore storage quota / privacy mode failures
  }
}

const selectJoinSlice = (s) => ({
  preloaderDone: s.preloaderPhase === 'done' || s.introCompleted,
});

export function JoinSection({ reducedMotion = false }) {
  const sectionRef = useRef(null);
  const timerRef = useRef(null);

  const { preloaderDone } = useSceneState(selectJoinSlice);

  const [email, setEmail] = useState('');
  const [status, setStatus] = useState('idle'); // 'idle' | 'submitting' | 'success' | 'error'
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [subscribedEmail, setSubscribedEmail] = useState('');

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || !preloaderDone) return undefined;

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: el,
        start: 'top 48%',
        end: 'bottom 45%',
        refreshPriority: -5,
        invalidateOnRefresh: true,
        onEnter: () => updateDiscreteState({ activeSection: 'join' }),
        onEnterBack: () => updateDiscreteState({ activeSection: 'join' }),
        onLeaveBack: () => updateDiscreteState({ activeSection: 'qa' }),
      });

      ScrollTrigger.create({
        trigger: el,
        start: 'top 56px',
        end: 'bottom 56px',
        refreshPriority: -5,
        invalidateOnRefresh: true,
        onEnter: () => updateDiscreteState({ headerLight: false }),
        onEnterBack: () => updateDiscreteState({ headerLight: false }),
        onLeaveBack: () => updateDiscreteState({ headerLight: true }),
      });

      const animEls = el.querySelectorAll('.join-anim-in');
      if (reducedMotion) {
        gsap.set(animEls, { opacity: 1, y: 0 });
        return;
      }

      gsap.fromTo(
        animEls,
        { opacity: 0, y: 24 },
        {
          opacity: 1,
          y: 0,
          duration: 0.62,
          stagger: 0.08,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: el,
            start: 'top 78%',
            end: 'top 30%',
            toggleActions: 'play none none reverse',
            invalidateOnRefresh: true,
          },
        }
      );
    }, el);

    ScrollTrigger.refresh();
    return () => ctx.revert();
  }, [preloaderDone, reducedMotion]);

  const handleSubmit = useCallback(
    (e) => {
      e.preventDefault();
      if (status === 'submitting') return;

      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail) {
        setStatus('error');
        setFeedbackMsg('Please enter your email address before subscribing.');
        return;
      }

      if (!EMAIL_RE.test(cleanEmail)) {
        setStatus('error');
        setFeedbackMsg('Enter a valid email address (for example, name@domain.com).');
        return;
      }

      const existing = loadSavedEmails();
      if (existing.has(cleanEmail) || cleanEmail === subscribedEmail) {
        setStatus('error');
        setFeedbackMsg('This email is already registered for First Dibs preview notifications.');
        return;
      }

      setStatus('submitting');
      setFeedbackMsg('');

      timerRef.current = window.setTimeout(() => {
        saveEmailLocally(cleanEmail);
        setSubscribedEmail(cleanEmail);
        setStatus('success');
        setFeedbackMsg(
          `${cleanEmail} saved for First Dibs preview. No external mailing list API is connected yet — connect your email provider (e.g. Resend / Klaviyo) before live launch.`
        );
        setEmail('');
      }, reducedMotion ? 160 : 520);
    },
    [email, reducedMotion, status, subscribedEmail]
  );

  return (
    <section
      ref={sectionRef}
      id="section-join"
      className="join-section"
      aria-label="Join First Dibs Newsletter"
    >
      <div className="join-backdrop" aria-hidden="true">
        <span className="join-ring join-ring--outer" />
        <span className="join-ring join-ring--inner" />
        <div className="join-glow" />
      </div>

      <div className="join-container">
        <div className="join-card">
          <div className="join-card__meta join-anim-in">
            <span className="tech-label join-eyebrow">EARLY ACCESS — FIRST DIBS</span>
            <span className="tech-label join-mode-pill">LOCAL PREVIEW FORM</span>
          </div>

          <h2 className="display-heading join-heading join-anim-in">
            <span>GET FIRST DIBS ON</span>
            <span className="join-heading__accent">NEW CRUNCH DROPS</span>
          </h2>

          <p className="join-copy join-anim-in">
            Reserve front-of-line alerts when test-kitchen batches, seasonal Lay&apos;s heat
            editions, and curated 3-Pack drops unlock.
          </p>

          <form
            className="join-form join-anim-in"
            onSubmit={handleSubmit}
            noValidate
            aria-label="First Dibs email subscription"
          >
            <div className="join-input-group">
              <label htmlFor="join-email-input" className="sr-only">
                Email address for First Dibs notifications
              </label>
              <input
                id="join-email-input"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@crunchlab.in"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (status === 'error' || status === 'success') {
                    setStatus('idle');
                    setFeedbackMsg('');
                  }
                }}
                disabled={status === 'submitting'}
                aria-invalid={status === 'error'}
                aria-describedby="join-form-feedback"
                className={`join-input ${status === 'error' ? 'has-error' : ''}`}
                required
              />

              <button
                type="submit"
                className="join-submit-btn"
                disabled={status === 'submitting'}
              >
                {status === 'submitting' ? (
                  <>
                    <span className="join-spinner" aria-hidden="true" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <span>Claim First Dibs</span>
                    <span aria-hidden="true">→</span>
                  </>
                )}
              </button>
            </div>

            <div
              id="join-form-feedback"
              role={status === 'error' ? 'alert' : 'status'}
              aria-live="polite"
              className={`join-feedback ${
                status === 'error' ? 'is-error' : status === 'success' ? 'is-success' : ''
              }`}
            >
              {feedbackMsg}
            </div>
          </form>

          <div className="tech-label join-footnote join-anim-in">
            ZERO SPAM · DUPLICATE PROTECTION ACTIVE · FRONTEND INTERACTION ONLY UNTIL ESP INTEGRATION
          </div>
        </div>
      </div>
    </section>
  );
}

