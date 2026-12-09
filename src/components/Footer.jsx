import React from 'react';
import { LaysLogo } from '../assets/laysLogo.jsx';
import { NAV_ITEMS } from '../data/navigation.js';
import { setCartOpen } from '../services/cartActions.js';
import { computeCartSummary } from '../../shared/catalogPricing.js';
import { useSceneState } from '../hooks/useSceneState.js';

const selectFooterSlice = (s) => ({
  cartItems: s.cartItems,
});

export function Footer({ onNavigate }) {
  const { cartItems } = useSceneState(selectFooterSlice);
  const summary = computeCartSummary(cartItems);

  const jumpTo = (sectionId) => {
    onNavigate?.(sectionId);
  };

  return (
    <footer className="site-footer" aria-label="Crunch Lab Footer">
      <div className="site-footer__container">
        <div className="site-footer__grid">
          {/* Brand Identity */}
          <div className="site-footer__brand-col">
            <a
              href="#section-flavors"
              className="site-footer__brand"
              onClick={(e) => {
                e.preventDefault();
                jumpTo('flavors');
              }}
            >
              <LaysLogo className="site-footer__logo" />
              <span className="site-footer__wordmark">CRUNCH LAB</span>
            </a>

            <p className="site-footer__desc">
              Scroll-driven 3D Lay&apos;s crunch showcase powered by one persistent WebGL canvas,
              nine flavor worlds, and server-verified checkout architecture.
            </p>

            <div className="site-footer__badges" aria-hidden="true">
              <span className="tech-label site-footer__badge">9 FLAVORS</span>
              <span className="tech-label site-footer__badge">3-PACK SAVES ₹30</span>
            </div>
          </div>

          {/* Explore Sections */}
          <nav className="site-footer__col" aria-label="Footer navigation">
            <h3 className="tech-label site-footer__heading">EXPLORE</h3>
            <ul className="site-footer__links">
              {NAV_ITEMS.map((item) => (
                <li key={item.id}>
                  <a
                    href={item.target}
                    className="site-footer__link"
                    onClick={(e) => {
                      e.preventDefault();
                      jumpTo(item.id);
                    }}
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {/* Shop & Basket Actions */}
          <div className="site-footer__col">
            <h3 className="tech-label site-footer__heading">SHOP &amp; ORDERS</h3>
            <ul className="site-footer__links">
              <li>
                <a
                  href="#section-shop"
                  className="site-footer__link"
                  onClick={(e) => {
                    e.preventDefault();
                    jumpTo('shop');
                  }}
                >
                  Single Bags (₹50 each)
                </a>
              </li>
              <li>
                <a
                  href="#section-build-pack"
                  className="site-footer__link"
                  onClick={(e) => {
                    e.preventDefault();
                    jumpTo('build');
                  }}
                >
                  Custom 3-Pack (₹120 · Save ₹30)
                </a>
              </li>
              <li>
                <button
                  type="button"
                  className="site-footer__link site-footer__btn-link"
                  onClick={() => setCartOpen(true)}
                >
                  Open Basket ({summary.totalItemCount} {summary.totalItemCount === 1 ? 'item' : 'items'})
                </button>
              </li>
              <li>
                <a
                  href="#section-qa"
                  className="site-footer__link"
                  onClick={(e) => {
                    e.preventDefault();
                    jumpTo('qa');
                  }}
                >
                  Shipping, Pricing &amp; Payment Q&amp;A
                </a>
              </li>
            </ul>
          </div>

          {/* Early Access & Top Jump */}
          <div className="site-footer__col">
            <h3 className="tech-label site-footer__heading">CRUNCH DISPATCH</h3>
            <ul className="site-footer__links">
              <li>
                <a
                  href="#section-join"
                  className="site-footer__link"
                  onClick={(e) => {
                    e.preventDefault();
                    jumpTo('join');
                  }}
                >
                  Join First Dibs
                </a>
              </li>
              <li>
                <a
                  href="#section-rack"
                  className="site-footer__link"
                  onClick={(e) => {
                    e.preventDefault();
                    jumpTo('range');
                  }}
                >
                  Browse The Rack (09 Flavors)
                </a>
              </li>
              <li>
                <button
                  type="button"
                  className="site-footer__top-btn"
                  onClick={() => jumpTo('flavors')}
                >
                  <span>Back to Top</span>
                  <span aria-hidden="true">↑</span>
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="site-footer__bottom">
          <p className="site-footer__copy">
            &copy; {new Date().getFullYear()} Crunch Lab Concept Experience. All showcase code verified end-to-end.
          </p>
          <p className="site-footer__disclaimer">
            Portfolio / concept build. Lay&apos;s trademarks and product packaging concepts belong to their respective owners.
          </p>
        </div>
      </div>
    </footer>
  );
}

