/* ============================================================
   EVER LAB, Meta (Facebook) Pixel, consent-gated.
   Fires ONLY after the visitor grants marketing-cookie consent
   (window.everlabConsent.get().marketing === true), matching the
   site's cookie banner. Tracks the purchase funnel:
     PageView         every page
     ViewContent      gift-card / shop pages
     InitiateCheckout click on an Arbox "לרכישה אונליין" buy button
     Lead             WhatsApp purchase click (any WhatsApp click on the
                      gift-card page) + contact-form submit
     Purchase         /thank-you (Grow's success redirect), see below
   The reliable Purchase signal is server-side: api/grow-webhook.js
   (Grow webhook → Meta Conversions API), which also covers buyers
   who declined cookies or never return to /thank-you.
   ============================================================ */
(function () {
  'use strict';

  var PIXEL_ID = '1249727762563006';
  var started = false;

  function marketingOK() {
    try {
      var p = window.everlabConsent && window.everlabConsent.get && window.everlabConsent.get();
      return !!(p && p.marketing);
    } catch (e) { return false; }
  }

  function initPixel() {
    if (started) return;
    started = true;

    // Meta Pixel base code
    !function (f, b, e, v, n, t, s) {
      if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = [];
      t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
    }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');

    fbq('init', PIXEL_ID);
    fbq('track', 'PageView');

    var isShop = /\/giftcard/.test(location.pathname) || !!document.querySelector('.packs, .cat-grid-2');
    if (isShop) {
      try { fbq('track', 'ViewContent', { content_category: 'gift-card', content_name: document.title }); } catch (e) {}
    }

    // Purchase, fired on the post-payment thank-you page (<body data-everlab-purchase>).
    // Grow's success-redirect URL carries the amount/item, e.g.
    //   /thank-you?amount=990&item=couple
    // so we can report the real value even though payment happened off-site on Grow.
    if (document.body && document.body.hasAttribute('data-everlab-purchase')) {
      try {
        var qs = new URLSearchParams(location.search);
        var amt = Number((qs.get('amount') || qs.get('sum') || '').replace(/[^\d.]/g, ''));
        var d = { currency: 'ILS' };
        if (amt) { d.value = amt; }
        var item = qs.get('item'); if (item) { d.content_name = item; }
        // If Grow passes the transaction id back, use the same event_id as the server
        // event (api/grow-webhook.js: 'grow_' + transactionId) so Meta counts it once.
        var tx = qs.get('transactionId') || qs.get('transaction_id');
        if (tx && /^[\w-]{1,64}$/.test(tx)) { fbq('track', 'Purchase', d, { eventID: 'grow_' + tx }); }
        else { fbq('track', 'Purchase', d); }
      } catch (e) {}
    }
  }

  // Pull a ₪ amount from the nearest product card, for event value (helps ad optimization).
  function priceNear(el) {
    var card = el.closest && el.closest('.pack, .cat-card, article');
    var p = card && card.querySelector && card.querySelector('.price, .cat-card-desc');
    var m = p && (p.textContent || '').match(/([\d,]+)\s*₪/);
    return m ? Number(m[1].replace(/,/g, '')) : null;
  }

  // Buy-intent clicks (listener always attached; fbq only exists after consent).
  document.addEventListener('click', function (e) {
    if (!window.fbq) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (/arbox\.link|grow\.link/.test(href)) {
      var data = { currency: 'ILS' };
      // data-value on the link wins (e.g. the gift-page hero button, which sits outside a price card)
      var v = Number(a.getAttribute('data-value')) || priceNear(a); if (v) data.value = v;
      try { fbq('track', 'InitiateCheckout', data); } catch (_) {}
    } else if (/wa\.me/.test(href) && (/\/giftcard/.test(location.pathname) ||
        /(לרכוש|רכישה|שובר)/.test((a.textContent || '') + ' ' + (a.getAttribute('aria-label') || '')))) {
      try { fbq('track', 'Lead', { content_category: 'whatsapp-purchase' }); } catch (_) {}
    }
  }, true);

  // Contact-form submit = Lead.
  document.addEventListener('submit', function (e) {
    if (!window.fbq) return;
    if (e.target && e.target.closest && e.target.closest('.closing-form')) {
      try { fbq('track', 'Lead', { content_category: 'contact-form' }); } catch (_) {}
    }
  }, true);

  function maybeStart() { if (marketingOK()) initPixel(); }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', maybeStart);
  } else {
    maybeStart();
  }
  // Fire as soon as consent is granted, and re-check in case the consent API inits slightly later.
  window.addEventListener('everlab:consent-updated', maybeStart);
  setTimeout(maybeStart, 1200);
})();
