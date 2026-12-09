import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FLAVORS } from '../data/flavors.js';
import {
  formatInrFromPaise,
  INDIAN_STATES,
  MAX_BUNDLE_QTY,
  MIN_BUNDLE_QTY,
} from '../../shared/catalogPricing.js';
import { useSceneState } from '../hooks/useSceneState.js';
import { sceneState, updateDiscreteState } from '../three/sceneState.js';
import {
  createOrUpdateOrder,
  fetchOrderById,
  initRazorpayOrder,
  loadRazorpayCheckoutScript,
  reportRazorpayStatus,
  requestOrderQuote,
  verifyRazorpayPayment,
} from '../services/checkoutApi.js';

const selectCheckoutSlice = (s) => ({
  checkoutOpen: s.checkoutOpen,
  checkoutStep: s.checkoutStep,
  buildPackSlots: s.buildPackSlots,
  buildPackQuantity: s.buildPackQuantity,
  checkoutCustomer: s.checkoutCustomer,
  checkoutConfig: s.checkoutConfig,
  checkoutQuote: s.checkoutQuote,
  activeOrder: s.activeOrder,
  checkoutIdempotencyKey: s.checkoutIdempotencyKey,
  shopBagUrls: s.shopBagUrls,
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PIN_RE = /^[1-9][0-9]{5}$/;

function validateCustomerClient(customer) {
  const errs = {};
  const fullName = String(customer.fullName || '').trim();
  const email = String(customer.email || '').trim();
  const digits = String(customer.phone || '').replace(/\D/g, '');
  const phone10 =
    digits.length === 12 && digits.startsWith('91')
      ? digits.slice(2)
      : digits.length === 11 && digits.startsWith('0')
        ? digits.slice(1)
        : digits;

  const addr1 = String(customer.addressLine1 || '').trim();
  const addr2 = String(customer.addressLine2 || '').trim();
  const city = String(customer.city || '').trim();
  const state = String(customer.state || '').trim();
  const pin = String(customer.postalCode || '').replace(/\D/g, '');

  if (fullName.length < 2) errs.fullName = 'Enter full name (min 2 characters).';
  if (!EMAIL_RE.test(email)) errs.email = 'Enter a valid email address.';
  if (!/^[6-9]\d{9}$/.test(phone10)) errs.phone = 'Enter a valid 10-digit Indian mobile number.';
  if (addr1.length < 5) errs.addressLine1 = 'Enter street address, building, or locality.';
  if (addr2.length < 2) errs.addressLine2 = 'Enter apartment, house/flat number, or floor.';
  if (city.length < 2) errs.city = 'Enter city or town.';
  if (!INDIAN_STATES.includes(state)) errs.state = 'Select a valid Indian state or UT.';
  if (!PIN_RE.test(pin)) errs.postalCode = 'Enter a valid 6-digit Indian PIN code.';

  return errs;
}

const STEPS = [
  { id: 'customer', num: '01', label: 'Details' },
  { id: 'review', num: '02', label: 'Review' },
  { id: 'payment', num: '03', label: 'Payment' },
  { id: 'confirmation', num: '04', label: 'Confirmed' },
];

export function CheckoutModal({ reducedMotion }) {
  const {
    checkoutOpen,
    checkoutStep,
    buildPackSlots,
    buildPackQuantity,
    checkoutCustomer,
    checkoutConfig,
    checkoutQuote,
    activeOrder,
    checkoutIdempotencyKey,
    shopBagUrls,
  } = useSceneState(selectCheckoutSlice);

  const [fieldErrors, setFieldErrors] = useState({});
  const [formBannerError, setFormBannerError] = useState(null);
  const [busyAction, setBusyAction] = useState(null); // 'quote' | 'create' | 'pay' | 'verify' | 'refresh'
  const [gatewayResponse, setGatewayResponse] = useState(null);
  const [paymentErrorInfo, setPaymentErrorInfo] = useState(null);
  const [showReceiptDetails, setShowReceiptDetails] = useState(false);

  const panelRef = useRef(null);
  const inFlightPaymentRef = useRef(false);

  const normalizedSlots = useMemo(
    () =>
      [0, 1, 2].map((idx) => {
        const val = Array.isArray(buildPackSlots) ? buildPackSlots[idx] : null;
        return typeof val === 'string' ? val : null;
      }),
    [buildPackSlots]
  );

  const hasCartItems = useMemo(() => normalizedSlots.some(Boolean), [normalizedSlots]);
  const safeQty = Math.min(
    MAX_BUNDLE_QTY,
    Math.max(MIN_BUNDLE_QTY, Math.round(Number(buildPackQuantity) || 1))
  );

  const flavorMetaById = useMemo(() => {
    const map = new Map();
    FLAVORS.forEach((f, idx) => map.set(f.id, { flavor: f, flavorIdx: idx }));
    return map;
  }, []);

  // Scroll panel top cleanly whenever step changes
  useEffect(() => {
    if (checkoutOpen && panelRef.current) {
      panelRef.current.scrollTop = 0;
    }
  }, [checkoutOpen, checkoutStep]);

  const handleClose = useCallback(() => {
    if (busyAction === 'verify') return;
    setFormBannerError(null);
    updateDiscreteState({ checkoutOpen: false });
  }, [busyAction]);

  // Escape key dismissal
  useEffect(() => {
    if (!checkoutOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [checkoutOpen, handleClose]);

  const updateCustomerField = useCallback((field, value) => {
    const current = sceneState.checkoutCustomer || {};
    updateDiscreteState({
      checkoutCustomer: {
        ...current,
        [field]: value,
      },
    });
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const copy = { ...prev };
      delete copy[field];
      return copy;
    });
    setFormBannerError(null);
  }, []);

  const handleContinueToReview = useCallback(
    async (e) => {
      e.preventDefault();
      if (!hasCartItems) {
        setFormBannerError('Your cart is empty. Add at least one flavor before reviewing your order.');
        return;
      }

      const errs = validateCustomerClient(checkoutCustomer);
      if (Object.keys(errs).length > 0) {
        setFieldErrors(errs);
        setFormBannerError('Please fill in all required delivery fields accurately.');
        const firstBadKey = Object.keys(errs)[0];
        const firstEl = panelRef.current?.querySelector(`[name="${firstBadKey}"]`);
        firstEl?.focus?.();
        return;
      }

      setBusyAction('quote');
      setFormBannerError(null);
      try {
        const quote = await requestOrderQuote({
          selectionSlots: normalizedSlots,
          packQuantity: safeQty,
        });
        updateDiscreteState({
          checkoutQuote: quote,
          checkoutStep: 'review',
        });
      } catch (err) {
        setFormBannerError(err.message || 'Unable to verify pricing quote with backend server.');
      } finally {
        setBusyAction(null);
      }
    },
    [hasCartItems, checkoutCustomer, normalizedSlots, safeQty]
  );

  const launchRazorpayCheckout = useCallback(
    async ({ orderRecord, rzpInit }) => {
      if (inFlightPaymentRef.current) return;
      inFlightPaymentRef.current = true;
      setBusyAction('pay');
      setPaymentErrorInfo(null);

      try {
        const RazorpayCtor = await loadRazorpayCheckoutScript();
        setBusyAction(null);

        const options = {
          key: rzpInit.keyId,
          amount: rzpInit.amountPaise,
          currency: rzpInit.currency,
          name: "Lay's Crunch Lab",
          description: orderRecord.bundleSummary.bundleName,
          order_id: rzpInit.razorpayOrderId,
          prefill: {
            name: orderRecord.customer.fullName,
            email: orderRecord.customer.email,
            contact: orderRecord.customer.phone,
          },
          notes: {
            orderNumber: orderRecord.orderNumber,
            paymentMode: rzpInit.mode,
          },
          theme: {
            color: '#BA0F24',
          },
          handler: async (response) => {
            setBusyAction('verify');
            try {
              const verifiedRes = await verifyRazorpayPayment({
                orderId: orderRecord.id,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              });

              updateDiscreteState({
                activeOrder: verifiedRes.order,
                checkoutStep: 'confirmation',
                buildPackSlots: [null, null, null],
                buildPackQuantity: 1,
                checkoutIdempotencyKey: null,
              });
            } catch (err) {
              setPaymentErrorInfo({
                type: 'FAILED',
                title: 'Payment Verification Failed',
                message:
                  err.message ||
                  'Could not verify Razorpay signature cleanly. Order was not marked paid.',
                order: err.data?.order || orderRecord,
              });
              updateDiscreteState({
                activeOrder: err.data?.order || orderRecord,
                checkoutStep: 'error',
              });
            } finally {
              inFlightPaymentRef.current = false;
              setBusyAction(null);
            }
          },
          modal: {
            ondismiss: async () => {
              try {
                const statusRes = await reportRazorpayStatus({
                  orderId: orderRecord.id,
                  status: 'CANCELLED',
                  errorCode: 'MODAL_DISMISSED',
                  reason: 'Payment popup was closed before finishing payment.',
                  razorpayOrderId: rzpInit.razorpayOrderId,
                });
                updateDiscreteState({
                  activeOrder: statusRes.order,
                  checkoutStep: 'error',
                });
                setPaymentErrorInfo({
                  type: 'CANCELLED',
                  title: 'Payment Cancelled',
                  message:
                    'You closed the payment window before completing payment. Your cart and delivery details are still saved if you want to retry.',
                  order: statusRes.order,
                });
              } catch {
                updateDiscreteState({ checkoutStep: 'error' });
                setPaymentErrorInfo({
                  type: 'CANCELLED',
                  title: 'Payment Cancelled',
                  message: 'Payment window closed. Your items remain saved.',
                  order: orderRecord,
                });
              } finally {
                inFlightPaymentRef.current = false;
                setBusyAction(null);
              }
            },
          },
        };

        const rzp = new RazorpayCtor(options);
        rzp.on('payment.failed', async (failResp) => {
          const errMeta = failResp?.error || {};
          const desc =
            errMeta.description ||
            'Payment failed at the gateway. Your cart and order remain intact to retry.';
          try {
            const statusRes = await reportRazorpayStatus({
              orderId: orderRecord.id,
              status: 'FAILED',
              errorCode: errMeta.code || 'PAYMENT_FAILED',
              reason: desc,
              razorpayOrderId: errMeta.metadata?.order_id || rzpInit.razorpayOrderId,
              razorpayPaymentId: errMeta.metadata?.payment_id || null,
            });
            updateDiscreteState({
              activeOrder: statusRes.order,
              checkoutStep: 'error',
            });
            setPaymentErrorInfo({
              type: 'FAILED',
              title: 'Payment Failed',
              message: desc,
              order: statusRes.order,
            });
          } finally {
            inFlightPaymentRef.current = false;
            setBusyAction(null);
          }
        });

        rzp.open();
      } catch (err) {
        inFlightPaymentRef.current = false;
        setBusyAction(null);
        setPaymentErrorInfo({
          type: 'FAILED',
          title: 'Checkout Initialization Failed',
          message: err.message || 'Could not open Razorpay Checkout.',
          order: orderRecord,
        });
        updateDiscreteState({ checkoutStep: 'error' });
      }
    },
    []
  );

  const handleProceedToPayment = useCallback(async () => {
    if (!hasCartItems) {
      setFormBannerError('Cannot proceed because cart is empty.');
      return;
    }

    setBusyAction('create');
    setFormBannerError(null);
    setPaymentErrorInfo(null);

    try {
      const idemKey =
        checkoutIdempotencyKey ||
        `idem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

      const createdRes = await createOrUpdateOrder({
        selectionSlots: normalizedSlots,
        packQuantity: safeQty,
        customer: checkoutCustomer,
        idempotencyKey: idemKey,
      });

      const order = createdRes.order;
      const initRes = await initRazorpayOrder({ orderId: order.id });

      setGatewayResponse(initRes);
      updateDiscreteState({
        checkoutIdempotencyKey: idemKey,
        activeOrder: initRes.order || order,
        checkoutStep: 'payment',
      });

      if (initRes.configured) {
        await launchRazorpayCheckout({
          orderRecord: initRes.order || order,
          rzpInit: initRes,
        });
      }
    } catch (err) {
      if (err.errors) {
        setFieldErrors(err.errors);
        updateDiscreteState({ checkoutStep: 'customer' });
      }
      setFormBannerError(err.message || 'Could not create order on server.');
    } finally {
      setBusyAction(null);
    }
  }, [
    hasCartItems,
    checkoutIdempotencyKey,
    normalizedSlots,
    safeQty,
    checkoutCustomer,
    launchRazorpayCheckout,
  ]);

  const handleRetryPayment = useCallback(async () => {
    const order = activeOrder;
    if (!order || order.paymentStatus === 'PAID') return;

    setBusyAction('create');
    setPaymentErrorInfo(null);
    setFormBannerError(null);
    try {
      const initRes = await initRazorpayOrder({ orderId: order.id });
      setGatewayResponse(initRes);
      updateDiscreteState({
        activeOrder: initRes.order || order,
        checkoutStep: 'payment',
      });

      if (initRes.configured) {
        await launchRazorpayCheckout({
          orderRecord: initRes.order || order,
          rzpInit: initRes,
        });
      }
    } catch (err) {
      setPaymentErrorInfo({
        type: 'FAILED',
        title: 'Retry Failed',
        message: err.message || 'Could not re-initialize Razorpay order.',
        order,
      });
    } finally {
      setBusyAction(null);
    }
  }, [activeOrder, launchRazorpayCheckout]);

  const handleRefreshOrderStatus = useCallback(async () => {
    if (!activeOrder?.id) return;
    setBusyAction('refresh');
    try {
      const res = await fetchOrderById(activeOrder.id);
      const nextStep =
        res.order.paymentStatus === 'PAID'
          ? 'confirmation'
          : res.order.paymentStatus === 'FAILED' || res.order.paymentStatus === 'CANCELLED'
            ? 'error'
            : checkoutStep;

      if (res.order.paymentStatus === 'PAID') {
        updateDiscreteState({
          activeOrder: res.order,
          checkoutStep: nextStep,
          buildPackSlots: [null, null, null],
          buildPackQuantity: 1,
          checkoutIdempotencyKey: null,
        });
      } else {
        updateDiscreteState({
          activeOrder: res.order,
          checkoutStep: nextStep,
        });
      }
    } catch (err) {
      setFormBannerError(err.message || 'Could not refresh order status.');
    } finally {
      setBusyAction(null);
    }
  }, [activeOrder, checkoutStep]);

  if (!checkoutOpen) return null;

  const activeOrderOrQuotePricing =
    activeOrder && (checkoutStep === 'payment' || checkoutStep === 'confirmation' || checkoutStep === 'error')
      ? {
          currency: activeOrder.currency,
          items: activeOrder.items,
          bundleSummary: activeOrder.bundleSummary,
          subtotalPaise: activeOrder.subtotalPaise,
          discountPaise: activeOrder.discountPaise,
          shippingPaise: activeOrder.shippingPaise,
          taxPaise: activeOrder.taxPaise,
          totalPaise: activeOrder.totalPaise,
          shippingConfigured: activeOrder.shippingConfigured,
          taxConfigured: activeOrder.taxConfigured,
        }
      : checkoutQuote
        ? {
            currency: checkoutQuote.currency,
            items: checkoutQuote.items,
            bundleSummary: checkoutQuote.bundleSummary,
            subtotalPaise: checkoutQuote.pricing.subtotalPaise,
            discountPaise: checkoutQuote.pricing.discountPaise,
            shippingPaise: checkoutQuote.pricing.shipping.amountPaise,
            taxPaise: checkoutQuote.pricing.tax.amountPaise,
            totalPaise: checkoutQuote.pricing.totalPaise,
            shippingConfigured: checkoutQuote.pricing.shipping.configured,
            taxConfigured: checkoutQuote.pricing.tax.configured,
          }
        : null;

  const currentStepIdx = STEPS.findIndex((s) => s.id === checkoutStep);

  return (
    <div
      className={`cl-checkout-backdrop ${reducedMotion ? 'is-reduced' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cl-checkout-title"
      data-lenis-prevent
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div ref={panelRef} className="cl-checkout-panel" data-lenis-prevent>
        {/* Modal Header & 4-Step Progress Bar */}
        <header className="cl-co-header">
          <div className="cl-co-header__brand">
            <span className="tech-label cl-co-header__eyebrow">
              LAY&apos;S CRUNCH LAB — SECURE CHECKOUT
            </span>
            <h2 id="cl-checkout-title" className="cl-co-header__title">
              {checkoutStep === 'customer' && 'DELIVERY DETAILS'}
              {checkoutStep === 'review' && 'ORDER REVIEW'}
              {checkoutStep === 'payment' && 'RAZORPAY PAYMENT'}
              {checkoutStep === 'confirmation' && 'ORDER CONFIRMED'}
              {checkoutStep === 'error' && (paymentErrorInfo?.title?.toUpperCase() || 'PAYMENT ISSUE')}
            </h2>
          </div>

          <button
            type="button"
            className="cl-co-close"
            onClick={handleClose}
            disabled={busyAction === 'verify'}
            aria-label="Close checkout"
          >
            ×
          </button>
        </header>

        <ol className="cl-co-stepper" aria-label="Checkout workflow steps">
          {STEPS.map((st, idx) => {
            const isActive = checkoutStep === st.id;
            const isDone =
              checkoutStep === 'confirmation' ||
              (currentStepIdx >= 0 && idx < currentStepIdx);
            return (
              <li
                key={st.id}
                className={`cl-co-step ${isActive ? 'is-active' : ''} ${
                  isDone ? 'is-done' : ''
                }`}
              >
                <span className="cl-co-step__num">{isDone ? '✓' : st.num}</span>
                <span className="tech-label cl-co-step__label">{st.label}</span>
              </li>
            );
          })}
        </ol>

        {formBannerError && (
          <div className="cl-co-alert is-error" role="alert">
            <strong>Attention:</strong> {formBannerError}
          </div>
        )}

        {/* STEP 1: CUSTOMER DETAILS */}
        {checkoutStep === 'customer' && (
          <form className="cl-co-form" onSubmit={handleContinueToReview} noValidate>
            {!hasCartItems && (
              <div className="cl-co-alert is-warn" role="status">
                Your 3-Pack cart is empty. Close this window and add at least one flavor first.
              </div>
            )}

            <div className="cl-co-grid">
              <div className="cl-co-field cl-co-field--wide">
                <label htmlFor="co-fullName">
                  Full Name <span className="cl-co-req">*</span>
                </label>
                <input
                  id="co-fullName"
                  name="fullName"
                  type="text"
                  autoComplete="name"
                  placeholder="Aarav Sharma"
                  value={checkoutCustomer.fullName}
                  onChange={(e) => updateCustomerField('fullName', e.target.value)}
                  className={fieldErrors.fullName ? 'has-error' : ''}
                  required
                />
                {fieldErrors.fullName && (
                  <span className="cl-co-err">{fieldErrors.fullName}</span>
                )}
              </div>

              <div className="cl-co-field">
                <label htmlFor="co-email">
                  Email Address <span className="cl-co-req">*</span>
                </label>
                <input
                  id="co-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="aarav@example.in"
                  value={checkoutCustomer.email}
                  onChange={(e) => updateCustomerField('email', e.target.value)}
                  className={fieldErrors.email ? 'has-error' : ''}
                  required
                />
                {fieldErrors.email && (
                  <span className="cl-co-err">{fieldErrors.email}</span>
                )}
              </div>

              <div className="cl-co-field">
                <label htmlFor="co-phone">
                  Mobile Number (+91 India) <span className="cl-co-req">*</span>
                </label>
                <input
                  id="co-phone"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  placeholder="9876543210"
                  value={checkoutCustomer.phone}
                  onChange={(e) => updateCustomerField('phone', e.target.value)}
                  className={fieldErrors.phone ? 'has-error' : ''}
                  required
                />
                {fieldErrors.phone && (
                  <span className="cl-co-err">{fieldErrors.phone}</span>
                )}
              </div>

              <div className="cl-co-field cl-co-field--wide">
                <label htmlFor="co-address1">
                  Delivery Address (Street, Locality, Area) <span className="cl-co-req">*</span>
                </label>
                <input
                  id="co-address1"
                  name="addressLine1"
                  type="text"
                  autoComplete="address-line1"
                  placeholder="14 Marine Drive, Churchgate"
                  value={checkoutCustomer.addressLine1}
                  onChange={(e) => updateCustomerField('addressLine1', e.target.value)}
                  className={fieldErrors.addressLine1 ? 'has-error' : ''}
                  required
                />
                {fieldErrors.addressLine1 && (
                  <span className="cl-co-err">{fieldErrors.addressLine1}</span>
                )}
              </div>

              <div className="cl-co-field cl-co-field--wide">
                <label htmlFor="co-address2">
                  Apartment / House / Flat Details <span className="cl-co-req">*</span>
                </label>
                <input
                  id="co-address2"
                  name="addressLine2"
                  type="text"
                  autoComplete="address-line2"
                  placeholder="Flat 6B, Sea View Residency"
                  value={checkoutCustomer.addressLine2}
                  onChange={(e) => updateCustomerField('addressLine2', e.target.value)}
                  className={fieldErrors.addressLine2 ? 'has-error' : ''}
                  required
                />
                {fieldErrors.addressLine2 && (
                  <span className="cl-co-err">{fieldErrors.addressLine2}</span>
                )}
              </div>

              <div className="cl-co-field">
                <label htmlFor="co-city">
                  City <span className="cl-co-req">*</span>
                </label>
                <input
                  id="co-city"
                  name="city"
                  type="text"
                  autoComplete="address-level2"
                  placeholder="Mumbai"
                  value={checkoutCustomer.city}
                  onChange={(e) => updateCustomerField('city', e.target.value)}
                  className={fieldErrors.city ? 'has-error' : ''}
                  required
                />
                {fieldErrors.city && (
                  <span className="cl-co-err">{fieldErrors.city}</span>
                )}
              </div>

              <div className="cl-co-field">
                <label htmlFor="co-state">
                  State / UT <span className="cl-co-req">*</span>
                </label>
                <select
                  id="co-state"
                  name="state"
                  autoComplete="address-level1"
                  value={checkoutCustomer.state}
                  onChange={(e) => updateCustomerField('state', e.target.value)}
                  className={fieldErrors.state ? 'has-error' : ''}
                  required
                >
                  <option value="">Select state...</option>
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                {fieldErrors.state && (
                  <span className="cl-co-err">{fieldErrors.state}</span>
                )}
              </div>

              <div className="cl-co-field">
                <label htmlFor="co-pin">
                  Postal / PIN Code <span className="cl-co-req">*</span>
                </label>
                <input
                  id="co-pin"
                  name="postalCode"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  autoComplete="postal-code"
                  placeholder="400020"
                  value={checkoutCustomer.postalCode}
                  onChange={(e) =>
                    updateCustomerField('postalCode', e.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  className={fieldErrors.postalCode ? 'has-error' : ''}
                  required
                />
                {fieldErrors.postalCode && (
                  <span className="cl-co-err">{fieldErrors.postalCode}</span>
                )}
              </div>

              <div className="cl-co-field cl-co-field--wide">
                <label htmlFor="co-notes">Delivery Instructions (Optional)</label>
                <textarea
                  id="co-notes"
                  name="deliveryInstructions"
                  rows={2}
                  maxLength={300}
                  placeholder="Gate code, call on arrival, leave with security..."
                  value={checkoutCustomer.deliveryInstructions}
                  onChange={(e) => updateCustomerField('deliveryInstructions', e.target.value)}
                />
              </div>
            </div>

            <footer className="cl-co-actions">
              <button type="button" className="cl-co-btn is-ghost" onClick={handleClose}>
                Back to 3-Pack
              </button>
              <button
                type="submit"
                className="cl-co-btn is-primary"
                disabled={busyAction === 'quote' || !hasCartItems}
              >
                {busyAction === 'quote' ? 'Calculating Server Quote...' : 'Continue to Order Review'}
              </button>
            </footer>
          </form>
        )}

        {/* STEP 2: SERVER-VALIDATED ORDER REVIEW */}
        {checkoutStep === 'review' && checkoutQuote && (
          <div className="cl-co-review">
            <div className="cl-co-card">
              <div className="cl-co-card__head">
                <span className="tech-label">SHIPPING TO</span>
                <button
                  type="button"
                  className="cl-co-link"
                  onClick={() => updateDiscreteState({ checkoutStep: 'customer' })}
                >
                  Edit Details
                </button>
              </div>
              <p className="cl-co-addr-name">
                {checkoutCustomer.fullName} · {checkoutCustomer.phone}
              </p>
              <p className="cl-co-addr-lines">
                {checkoutCustomer.addressLine2}, {checkoutCustomer.addressLine1},{' '}
                {checkoutCustomer.city}, {checkoutCustomer.state} — {checkoutCustomer.postalCode}
              </p>
              <p className="cl-co-addr-sub">{checkoutCustomer.email}</p>
              {checkoutCustomer.deliveryInstructions && (
                <p className="cl-co-addr-note">
                  Note: &ldquo;{checkoutCustomer.deliveryInstructions}&rdquo;
                </p>
              )}
            </div>

            <div className="cl-co-card">
              <div className="cl-co-card__head">
                <span className="tech-label">{checkoutQuote.bundleSummary.bundleName}</span>
                <span className="tech-label cl-co-badge">
                  QTY {checkoutQuote.bundleSummary.packQuantity}
                </span>
              </div>

              <ul className="cl-co-items">
                {checkoutQuote.items.map((item) => {
                  const meta = flavorMetaById.get(item.flavorId);
                  const bagUrl = meta ? shopBagUrls?.[meta.flavorIdx] : null;
                  return (
                    <li key={item.flavorId} className="cl-co-item">
                      <span
                        className="cl-co-item__img"
                        style={{ '--accent': meta?.flavor?.color || '#f2b705' }}
                      >
                        {bagUrl ? (
                          <img src={bagUrl} alt={item.name} />
                        ) : (
                          <span>{item.skuCode}</span>
                        )}
                      </span>
                      <div className="cl-co-item__info">
                        <strong>{item.name}</strong>
                        <span>
                          Slot {item.slotNumber} · {item.weightGrams}g · Qty {item.quantity} ×{' '}
                          {formatInrFromPaise(item.unitPricePaise)}
                        </span>
                      </div>
                      <span className="cl-co-item__amt">
                        {formatInrFromPaise(item.lineSubtotalPaise)}
                      </span>
                    </li>
                  );
                })}
              </ul>

              <div className="cl-co-totals">
                <div className="cl-co-total-row">
                  <span>Items Subtotal</span>
                  <span>{formatInrFromPaise(checkoutQuote.pricing.subtotalPaise)}</span>
                </div>
                <div className="cl-co-total-row is-green">
                  <span>3-Pack Bundle Discount</span>
                  <span>
                    {checkoutQuote.pricing.discountPaise > 0
                      ? `−${formatInrFromPaise(checkoutQuote.pricing.discountPaise)}`
                      : '₹0 (Pick 3 unique flavors to save)'}
                  </span>
                </div>
                <div className="cl-co-total-row">
                  <span>Delivery Charges</span>
                  <span>
                    {checkoutQuote.pricing.shipping.configured ? (
                      checkoutQuote.pricing.shipping.amountPaise === 0 ? (
                        'FREE'
                      ) : (
                        formatInrFromPaise(checkoutQuote.pricing.shipping.amountPaise)
                      )
                    ) : (
                      <em className="cl-co-unconfigured">
                        Not configured (₹0 applied)
                      </em>
                    )}
                  </span>
                </div>
                <div className="cl-co-total-row">
                  <span>
                    {checkoutQuote.pricing.tax.configured
                      ? `${checkoutQuote.pricing.tax.label} (${(
                          checkoutQuote.pricing.tax.rateBps / 100
                        ).toFixed(2)}%)`
                      : 'Taxes'}
                  </span>
                  <span>
                    {checkoutQuote.pricing.tax.configured ? (
                      formatInrFromPaise(checkoutQuote.pricing.tax.amountPaise)
                    ) : (
                      <em className="cl-co-unconfigured">
                        Not configured (₹0 applied)
                      </em>
                    )}
                  </span>
                </div>
                <div className="cl-co-total-row is-grand">
                  <span>Final Amount Payable</span>
                  <strong>{formatInrFromPaise(checkoutQuote.pricing.totalPaise)}</strong>
                </div>
              </div>
            </div>

            <footer className="cl-co-actions">
              <button
                type="button"
                className="cl-co-btn is-ghost"
                onClick={() => updateDiscreteState({ checkoutStep: 'customer' })}
              >
                Back to Details
              </button>
              <button
                type="button"
                className="cl-co-btn is-primary"
                onClick={handleProceedToPayment}
                disabled={busyAction === 'create'}
              >
                {busyAction === 'create'
                  ? 'Creating Secure Order...'
                  : `Proceed to Payment · ${formatInrFromPaise(checkoutQuote.pricing.totalPaise)}`}
              </button>
            </footer>
          </div>
        )}

        {/* STEP 3: RAZORPAY PAYMENT & MERCHANT CREDENTIAL STATE */}
        {checkoutStep === 'payment' && activeOrder && (
          <div className="cl-co-payment">
            <div className="cl-co-card">
              <div className="cl-co-card__head">
                <span className="tech-label">ORDER #{activeOrder.orderNumber}</span>
                <span
                  className={`tech-label cl-co-mode-pill ${
                    gatewayResponse?.configured
                      ? gatewayResponse.mode === 'live'
                        ? 'is-live'
                        : 'is-test'
                      : 'is-unconfigured'
                  }`}
                >
                  {gatewayResponse?.configured
                    ? `RAZORPAY · ${gatewayResponse.mode.toUpperCase()} MODE`
                    : 'CREDENTIALS NOT CONFIGURED'}
                </span>
              </div>

              <div className="cl-co-pay-amount">
                <span>Payable Total (Server Verified)</span>
                <strong>{formatInrFromPaise(activeOrder.totalPaise)}</strong>
              </div>

              <p className="cl-co-pay-meta">
                Payment Status: <strong>{activeOrder.paymentStatus}</strong> · Order Status:{' '}
                <strong>{activeOrder.orderStatus}</strong>
              </p>

              {gatewayResponse?.configured ? (
                <div className="cl-co-pay-box">
                  <p>
                    Click below to open Razorpay Checkout in{' '}
                    <strong>{gatewayResponse.mode.toUpperCase()}</strong> mode. After payment, your
                    signature is verified securely on the backend before confirming your order.
                  </p>
                  <button
                    type="button"
                    className="cl-co-btn is-primary"
                    disabled={busyAction === 'pay' || busyAction === 'verify'}
                    onClick={() =>
                      launchRazorpayCheckout({
                        orderRecord: activeOrder,
                        rzpInit: gatewayResponse,
                      })
                    }
                  >
                    {busyAction === 'verify'
                      ? 'Verifying Signature...'
                      : busyAction === 'pay'
                        ? 'Opening Razorpay...'
                        : `Pay ${formatInrFromPaise(activeOrder.totalPaise)} via Razorpay`}
                  </button>
                </div>
              ) : (
                <div className="cl-co-setup-notice" role="status">
                  <h3>Razorpay Merchant Credentials Required</h3>
                  <p>
                    Your order <strong>{activeOrder.orderNumber}</strong> has been persisted safely
                    in SQLite as <code>AWAITING_PAYMENT</code>. No simulated transaction was marked
                    as paid because merchant credentials are not configured yet.
                  </p>
                  <ul>
                    <li>
                      Add <code>RAZORPAY_KEY_ID</code>, <code>RAZORPAY_KEY_SECRET</code>, and{' '}
                      <code>RAZORPAY_WEBHOOK_SECRET</code> to your server <code>.env</code> file.
                    </li>
                    <li>
                      Keep <code>PAYMENT_MODE=test</code> with <code>rzp_test_*</code> keys until
                      ready for production <code>rzp_live_*</code> credentials.
                    </li>
                    <li>
                      Configure Razorpay Dashboard Webhook URL to{' '}
                      <code>/api/webhooks/razorpay</code> for <code>payment.captured</code>,{' '}
                      <code>order.paid</code>, <code>payment.failed</code>, and{' '}
                      <code>payment.authorized</code>.
                    </li>
                  </ul>
                  {gatewayResponse?.setupRequired?.length > 0 && (
                    <p className="tech-label cl-co-missing">
                      MISSING ENV VARS: {gatewayResponse.setupRequired.join(' · ')}
                    </p>
                  )}
                </div>
              )}
            </div>

            <footer className="cl-co-actions">
              <button
                type="button"
                className="cl-co-btn is-ghost"
                onClick={() => updateDiscreteState({ checkoutStep: 'review' })}
              >
                Back to Review
              </button>
              <button
                type="button"
                className="cl-co-btn is-secondary"
                onClick={handleRefreshOrderStatus}
                disabled={busyAction === 'refresh'}
              >
                {busyAction === 'refresh' ? 'Checking...' : 'Check Order Status'}
              </button>
            </footer>
          </div>
        )}

        {/* STEP 4: VERIFIED ORDER CONFIRMATION */}
        {checkoutStep === 'confirmation' && activeOrder && (
          <div className="cl-co-confirm">
            <div className="cl-co-confirm__hero">
              <span className="cl-co-confirm__icon" aria-hidden="true">
                ✓
              </span>
              <div>
                <span className="tech-label cl-co-confirm__kicker">
                  ORDER #{activeOrder.orderNumber} · {activeOrder.paymentStatus}
                </span>
                <h3>THANK YOU, {activeOrder.customer.fullName.toUpperCase()}!</h3>
                <p>
                  Your payment of{' '}
                  <strong>{formatInrFromPaise(activeOrder.totalPaise)}</strong> is verified by
                  HMAC-SHA256 signature and recorded permanently.
                </p>
              </div>
            </div>

            {activeOrderOrQuotePricing && (
              <div className="cl-co-card">
                <div className="cl-co-card__head">
                  <span className="tech-label">PURCHASED ITEMS</span>
                  <span className="tech-label cl-co-badge">
                    {activeOrder.orderStatus}
                  </span>
                </div>
                <ul className="cl-co-items">
                  {activeOrder.items.map((item) => {
                    const meta = flavorMetaById.get(item.flavorId);
                    const bagUrl = meta ? shopBagUrls?.[meta.flavorIdx] : null;
                    return (
                      <li key={item.flavorId} className="cl-co-item">
                        <span
                          className="cl-co-item__img"
                          style={{ '--accent': meta?.flavor?.color || '#f2b705' }}
                        >
                          {bagUrl ? <img src={bagUrl} alt={item.name} /> : <span>{item.skuCode}</span>}
                        </span>
                        <div className="cl-co-item__info">
                          <strong>{item.name}</strong>
                          <span>
                            Slot {item.slotNumber} · Qty {item.quantity} ×{' '}
                            {formatInrFromPaise(item.unitPricePaise)}
                          </span>
                        </div>
                        <span className="cl-co-item__amt">
                          {formatInrFromPaise(item.lineSubtotalPaise)}
                        </span>
                      </li>
                    );
                  })}
                </ul>

                <div className="cl-co-totals">
                  <div className="cl-co-total-row">
                    <span>Subtotal</span>
                    <span>{formatInrFromPaise(activeOrder.subtotalPaise)}</span>
                  </div>
                  {activeOrder.discountPaise > 0 && (
                    <div className="cl-co-total-row is-green">
                      <span>Bundle Discount</span>
                      <span>−{formatInrFromPaise(activeOrder.discountPaise)}</span>
                    </div>
                  )}
                  <div className="cl-co-total-row is-grand">
                    <span>Total Paid ({activeOrder.currency})</span>
                    <strong>{formatInrFromPaise(activeOrder.totalPaise)}</strong>
                  </div>
                </div>
              </div>
            )}

            <div className="cl-co-card">
              <div className="cl-co-card__head">
                <span className="tech-label">CUSTOMER &amp; PAYMENT REFERENCE</span>
                <button
                  type="button"
                  className="cl-co-link"
                  onClick={() => setShowReceiptDetails((v) => !v)}
                >
                  {showReceiptDetails ? 'Hide Order Details' : 'Order Details View'}
                </button>
              </div>
              <p className="cl-co-addr-name">{activeOrder.customer.fullName}</p>
              <p className="cl-co-addr-lines">
                {activeOrder.customer.addressLine2}, {activeOrder.customer.addressLine1},{' '}
                {activeOrder.customer.city}, {activeOrder.customer.state} —{' '}
                {activeOrder.customer.postalCode}
              </p>
              <p className="cl-co-addr-sub">
                {activeOrder.customer.email} · {activeOrder.customer.phone}
              </p>

              {showReceiptDetails && (
                <div className="cl-co-receipt-meta">
                  <div>
                    <span>Internal Order ID</span>
                    <code>{activeOrder.id}</code>
                  </div>
                  <div>
                    <span>Razorpay Order ID</span>
                    <code>{activeOrder.razorpayOrderId || 'N/A'}</code>
                  </div>
                  <div>
                    <span>Razorpay Payment ID</span>
                    <code>{activeOrder.razorpayPaymentId || 'N/A'}</code>
                  </div>
                  <div>
                    <span>Mode / Signature</span>
                    <code>
                      {activeOrder.paymentMode?.toUpperCase()} ·{' '}
                      {activeOrder.razorpaySignatureVerified ? 'HMAC Verified' : 'Pending'}
                    </code>
                  </div>
                  <div>
                    <span>Timestamp</span>
                    <code>{activeOrder.updatedAt}</code>
                  </div>
                </div>
              )}
            </div>

            <footer className="cl-co-actions">
              <button type="button" className="cl-co-btn is-primary" onClick={handleClose}>
                Done · Back to Crunch Lab
              </button>
            </footer>
          </div>
        )}

        {/* FAILED OR CANCELLED RETRY STATE */}
        {checkoutStep === 'error' && (
          <div className="cl-co-error-view">
            <div className="cl-co-card is-error-card">
              <span className="tech-label cl-co-badge-err">
                {paymentErrorInfo?.type || activeOrder?.paymentStatus || 'FAILED'}
              </span>
              <h3>{paymentErrorInfo?.title || 'Payment Was Not Completed'}</h3>
              <p>
                {paymentErrorInfo?.message ||
                  activeOrder?.failureReason ||
                  'Your payment did not succeed. Your 3-Pack items and customer details are still saved so you can retry cleanly.'}
              </p>
              {activeOrder && (
                <p className="cl-co-pay-meta">
                  Saved Order Reference: <strong>{activeOrder.orderNumber}</strong> ·{' '}
                  Amount: <strong>{formatInrFromPaise(activeOrder.totalPaise)}</strong>
                </p>
              )}
            </div>

            <footer className="cl-co-actions">
              <button
                type="button"
                className="cl-co-btn is-ghost"
                onClick={() => updateDiscreteState({ checkoutStep: 'review' })}
              >
                Edit / Review Order
              </button>
              {activeOrder && activeOrder.paymentStatus !== 'PAID' && (
                <button
                  type="button"
                  className="cl-co-btn is-primary"
                  onClick={handleRetryPayment}
                  disabled={busyAction === 'create'}
                >
                  {busyAction === 'create' ? 'Preparing Retry...' : 'Retry Payment'}
                </button>
              )}
            </footer>
          </div>
        )}
      </div>
    </div>
  );
}

