import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useSceneState } from '../hooks/useSceneState.js';
import { sceneState, updateDiscreteState } from '../three/sceneState.js';

gsap.registerPlugin(ScrollTrigger);

const FAQ_CATEGORIES = [
  { id: 'all', label: 'ALL TOPICS' },
  { id: 'products', label: 'FLAVORS & CRAFT' },
  { id: 'orders', label: 'ORDERS & PRICING' },
  { id: 'delivery', label: 'PACKAGING & CHECKOUT' },
];

const FAQ_ITEMS = [
  {
    id: 'faq-flavors',
    category: 'products',
    code: '01',
    question: 'Which nine Lay’s flavors are featured in Crunch Lab?',
    answer:
      "You can explore and add all nine signature profiles across Hero, Shop, and The Rack: Classic, Sour Cream & Onion, Barbecue, Salt & Vinegar, Flamin' Hot, Cheddar & Sour Cream, All Dressed, Sweet Southern Heat Barbecue, and Bacon Grilled Cheese.",
  },
  {
    id: 'faq-pricing',
    category: 'orders',
    code: '02',
    question: 'How does pricing work between individual bags and Build Your 3 Pack?',
    answer:
      'Every individual 52g bag added from Shop or The Rack is priced at ₹50 with no bundle discount applied. When you craft a Custom 3-Pack with 3 unique flavors in Build Your 3 Pack, the 3-Pack bundle is priced at ₹120 — saving ₹30 compared to buying three single bags separately.',
  },
  {
    id: 'faq-unlimited-cart',
    category: 'orders',
    code: '03',
    question: 'Can I order more than three products or mix bundles with single bags?',
    answer:
      'Yes. While each Custom 3-Pack tray holds 3 unique flavors per bundle, your Shopping Cart supports unlimited items, adjustable quantities per item, and mixing individual bags alongside one or more Custom 3-Pack bundles.',
  },
  {
    id: 'faq-freshness',
    category: 'products',
    code: '04',
    question: 'How does the pillow packaging keep the potato chips intact and crisp?',
    answer:
      'Each bag pairs nitrogen-cushioned headspace with multi-layer foil-lined barrier film and precision heat-sealed crimps. This shields paper-thin slices from transit crushing, light, and moisture.',
  },
  {
    id: 'faq-checkout',
    category: 'delivery',
    code: '05',
    question: 'How are order totals, shipping, taxes, and Razorpay payments verified?',
    answer:
      'All line totals, bundle discounts, and final payable amounts are recalculated exclusively on the server in integer INR paise. Payments run through Razorpay Test Mode with cryptographic HMAC-SHA256 signature verification, while optional shipping and GST rules show their exact configuration state before payment.',
  },
  {
    id: 'faq-retry',
    category: 'delivery',
    code: '06',
    question: 'What happens if I cancel payment or a card attempt fails?',
    answer:
      'Your Cart items, customer delivery details, and server order reference remain safely saved in SQLite without creating duplicate paid orders. You can inspect details and retry payment anytime without losing your selections.',
  },
  {
    id: 'faq-concept',
    category: 'delivery',
    code: '07',
    question: 'Is Crunch Lab an official Lay’s retail storefront?',
    answer:
      'Crunch Lab is an interactive 3D e-commerce concept and portfolio experience. Lay’s brand marks and product packaging concepts belong to their respective owners, and live retail transactions remain disabled unless real merchant gateway credentials are configured.',
  },
];

const selectFaqSlice = (s) => ({
  preloaderDone: s.preloaderPhase === 'done' || s.introCompleted,
});

export function FaqSection({ reducedMotion = false }) {
  const sectionRef = useRef(null);
  const triggerRefs = useRef([]);

  const { preloaderDone } = useSceneState(selectFaqSlice);
  const [activeCategory, setActiveCategory] = useState('all');
  const [openId, setOpenId] = useState(FAQ_ITEMS[0].id);

  const visibleItems = useMemo(() => {
    if (activeCategory === 'all') return FAQ_ITEMS;
    return FAQ_ITEMS.filter((item) => item.category === activeCategory);
  }, [activeCategory]);

  // Ensure an open panel stays valid when switching category filters
  useEffect(() => {
    if (visibleItems.length > 0 && !visibleItems.some((item) => item.id === openId)) {
      setOpenId(visibleItems[0].id);
    }
  }, [visibleItems, openId]);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || !preloaderDone) return undefined;

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: el,
        start: 'top 46%',
        end: 'bottom 45%',
        refreshPriority: -4,
        invalidateOnRefresh: true,
        onEnter: () => {
          sceneState.creamMix = 1;
          updateDiscreteState({ activeSection: 'qa' });
        },
        onEnterBack: () => {
          sceneState.creamMix = 1;
          updateDiscreteState({ activeSection: 'qa' });
        },
        onLeaveBack: () => {
          updateDiscreteState({ activeSection: 'range' });
        },
      });

      ScrollTrigger.create({
        trigger: el,
        start: 'top 56px',
        end: 'bottom 56px',
        refreshPriority: -4,
        invalidateOnRefresh: true,
        onEnter: () => updateDiscreteState({ headerLight: true }),
        onEnterBack: () => updateDiscreteState({ headerLight: true }),
      });

      const animEls = el.querySelectorAll('.faq-anim-in');
      if (reducedMotion) {
        gsap.set(animEls, { opacity: 1, y: 0 });
        return;
      }

      gsap.fromTo(
        animEls,
        { opacity: 0, y: 22 },
        {
          opacity: 1,
          y: 0,
          duration: 0.56,
          stagger: 0.06,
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

  const handleToggleItem = useCallback((id) => {
    setOpenId((curr) => (curr === id ? null : id));
  }, []);

  const handleAccordionKeyDown = useCallback(
    (e, idx) => {
      if (!visibleItems.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        triggerRefs.current[(idx + 1) % visibleItems.length]?.focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        triggerRefs.current[(idx - 1 + visibleItems.length) % visibleItems.length]?.focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        triggerRefs.current[0]?.focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        triggerRefs.current[visibleItems.length - 1]?.focus();
      }
    },
    [visibleItems]
  );

  return (
    <section
      ref={sectionRef}
      id="section-qa"
      className="faq-section"
      aria-label="Frequently Asked Questions"
    >
      <div className="faq-container">
        <div className="faq-grid">
          {/* Left Sticky Editorial Column */}
          <div className="faq-intro-col">
            <span className="tech-label faq-eyebrow faq-anim-in">Q&amp;A — LAB NOTES</span>
            <h2 className="display-heading faq-heading faq-anim-in">
              <span>ASKED &amp;</span>
              <span>ANSWERED</span>
            </h2>
            <p className="faq-subtitle faq-anim-in">
              Everything you need to know about our nine Lay&apos;s crunch flavors, 3-Pack savings,
              unlimited cart flow, and server-verified Razorpay checkout.
            </p>

            <div
              className="faq-filters faq-anim-in"
              role="group"
              aria-label="Filter questions by topic"
            >
              {FAQ_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className={`faq-filter-btn ${activeCategory === cat.id ? 'is-active' : ''}`}
                  onClick={() => setActiveCategory(cat.id)}
                  aria-pressed={activeCategory === cat.id}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Right Accessible Accordion Column */}
          <div className="faq-list faq-anim-in" role="list" aria-label="FAQ items">
            {visibleItems.map((item, idx) => {
              const isOpen = openId === item.id;
              const panelId = `${item.id}-panel`;
              const buttonId = `${item.id}-button`;

              return (
                <article
                  key={item.id}
                  role="listitem"
                  className={`faq-item ${isOpen ? 'is-open' : ''}`}
                >
                  <h3 className="faq-item__header">
                    <button
                      ref={(el) => {
                        triggerRefs.current[idx] = el;
                      }}
                      id={buttonId}
                      type="button"
                      className="faq-trigger"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => handleToggleItem(item.id)}
                      onKeyDown={(e) => handleAccordionKeyDown(e, idx)}
                    >
                      <span className="tech-label faq-trigger__code">{item.code}</span>
                      <span className="faq-trigger__question">{item.question}</span>
                      <span className="faq-trigger__icon" aria-hidden="true">
                        <span />
                        <span />
                      </span>
                    </button>
                  </h3>

                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={buttonId}
                    className="faq-panel"
                    hidden={!isOpen}
                  >
                    <div className="faq-panel__inner">
                      <p className="faq-panel__answer">{item.answer}</p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

